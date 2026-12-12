"use server";

import { lpHost } from "@/lp/host/server";
import {
  countLpAssets,
  getLpPage,
  listLpNavPages,
  getLpVersion,
  insertLpAsset,
  insertLpVersion,
  latestLpVersionAt,
  listLpVersions,
  type LpVersionSummary,
  pruneAutoVersions,
  publishLpPage,
  saveLpDraftIfUnchanged,
} from "@/lp/server/store";
import { type LpDoc, lpImageProblem, normalizeLpDoc, sniffImageType } from "@/lp/core/doc";
import { checkpointLabel, shouldAutoCheckpoint } from "@/lp/core/history";
import { invalidateLpInAction } from "@/lp/server/cache";
import { addToNavAfterFirstPublish, isFirstPublish, type NavShared } from "@/lp/server/nav";
import { getLpSite } from "@/lp/server/site";
import { navLabelFor } from "@/lp/core/site";
import { requireLpEdit } from "@/lp/server/guards";
import { rememberAdminOrigin } from "@/lp/server/origin";
import { queueIndexNow } from "@/lp/server/indexnow";

/** navAdded = 初めて公開して、ナビの末尾に足したときの、ページの名前 / navFull = 足したかったがナビがいっぱいで足せなかった / navShared = 共通のヘッダー・ナビ・フッターに切り替わった(いずれも画面でお知らせする) */
export type SaveResult = { ok: true; updatedAt: string; navAdded?: string; navFull?: true; navShared?: NavShared; inNav?: boolean } | { conflict: true } | { error: string };

/** 自動保存の監査ログは、同じ人・同じ LP について 30 分に 1 件にまとめる */
const EDIT_AUDIT_WINDOW_MS = 30 * 60 * 1000;

const fail = (e: unknown): { error: string } => ({ error: e instanceof Error ? e.message : "保存できませんでした" });

/** 下書きの自動保存。base = 編集画面が最後に読んだ・保存した updatedAt(ほかの画面で先に保存されていたら conflict) */
export async function saveDraft(id: number, doc: LpDoc, base: string): Promise<SaveResult> {
  try {
    await requireLpEdit();
    const draft = normalizeLpDoc(doc);
    const actor = await lpHost.auth.actor();
    // 最後の履歴から 30 分以上たっていたら、書き換える前の下書きを自動の保存点に残す
    const page = await getLpPage(id);
    if (!page) return { error: "この LP は削除されています" };
    if (page.updatedAt !== base) return { conflict: true };
    if (shouldAutoCheckpoint(await latestLpVersionAt(id))) {
      await insertLpVersion(id, page.draft, actor, "auto");
      await pruneAutoVersions(id);
    }
    const r = await saveLpDraftIfUnchanged(id, draft, base);
    if (r === "conflict") return { conflict: true };
    if (r === "missing") return { error: "この LP は削除されています" };
    if (!(await lpHost.audit.recent("lp.edit", id, actor, new Date(Date.now() - EDIT_AUDIT_WINDOW_MS).toISOString()))) {
      const page = await getLpPage(id);
      await lpHost.audit.record("lp.edit", { pageId: id, details: { title: page?.title, sections: draft.sections.length } });
    }
    return { ok: true, updatedAt: r };
  } catch (e) {
    return fail(e);
  }
}

/** 編集中の内容を保存して、そのまま公開する(公開の権限が要る) */
export async function publishDraft(id: number, doc: LpDoc, base: string): Promise<SaveResult> {
  try {
    const access = await requireLpEdit();
    if (!access.publish) return { error: "LP を公開する権限がありません" };
    const page = await getLpPage(id);
    if (!page) return { error: "この LP は削除されています" };
    if (page.updatedAt !== base) return { conflict: true };
    const draft = normalizeLpDoc(doc);
    await rememberAdminOrigin();
    const first = await isFirstPublish(id);
    const at = await publishLpPage(id, draft, await lpHost.auth.actor());
    await lpHost.audit.record("lp.publish", { pageId: id, details: { title: page.title, slug: page.slug, sections: draft.sections.length, first: page.published == null } });
    const nav = await addToNavAfterFirstPublish(id, first);
    invalidateLpInAction();
    await queueIndexNow([{ slug: page.slug, isHome: page.isHome }]);
    // 公開したあとに、このページがナビに出ているか(読むだけ。画面が「削除」の確認の文に使う。初めての公開でナビに足されると、画面を開いたときの値と変わる)
    const inNav = navLabelFor(await getLpSite(), await listLpNavPages(), id) !== null;
    return { ok: true, updatedAt: at, inNav, ...(nav.shared ? { navShared: nav.shared } : nav.added ? { navAdded: nav.added } : nav.full ? { navFull: true as const } : {}) };
  } catch (e) {
    return fail(e);
  }
}

export type UploadResult = { ok: true; url: string } | { error: string };

/** 写真を保存する(ブラウザで縮小済みのものを受け取る)。形式はファイルの中身で確かめる */
export async function uploadImage(id: number, fd: FormData): Promise<UploadResult> {
  try {
    await requireLpEdit();
    const page = await getLpPage(id);
    if (!page) return { error: "この LP は削除されています" };
    const file = fd.get("file");
    if (!(file instanceof File)) return { error: "写真を選んでください" };
    const bytes = new Uint8Array(await file.arrayBuffer());
    const problem = lpImageProblem(bytes, await countLpAssets(id));
    if (problem) return { error: problem };
    const url = await insertLpAsset(id, sniffImageType(bytes)!, bytes);
    await lpHost.audit.record("lp.image", { pageId: id, details: { title: page.title, size: bytes.length } });
    return { ok: true, url };
  } catch (e) {
    return fail(e);
  }
}

// ---- 履歴(保存点と、以前の版に戻す) ----

export async function listVersions(pageId: number): Promise<LpVersionSummary[]> {
  await requireLpEdit();
  return listLpVersions(pageId);
}

/**
 * 保存点を作る。manual = 手で作る(名前を付けられる) / ai = AI の案を反映する前(画面が自動で作る)。
 * doc = いまの編集中の内容(まだ保存していない変更も含めて残す)
 */
export async function createCheckpoint(pageId: number, doc: LpDoc, kind: "manual" | "ai", label?: string): Promise<{ ok: true } | { error: string }> {
  try {
    await requireLpEdit();
    const page = await getLpPage(pageId);
    if (!page) return { error: "この LP は削除されています" };
    const name = checkpointLabel(label);
    await insertLpVersion(pageId, normalizeLpDoc(doc), await lpHost.auth.actor(), kind, name);
    if (kind === "manual") await lpHost.audit.record("lp.checkpoint", { pageId: pageId, details: { title: page.title, label: name } });
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

/**
 * 以前の版を読み出す(編集画面で下書きに戻す)。戻す前のいまの内容は「戻す前」の保存点に残す。
 * 下書きを置き換えるだけで、公開中のページは変わらない(公開は別に行う)
 */
export async function restoreVersion(pageId: number, versionId: number, current: LpDoc): Promise<{ ok: true; doc: LpDoc } | { error: string }> {
  try {
    await requireLpEdit();
    const [page, v] = await Promise.all([getLpPage(pageId), getLpVersion(pageId, versionId)]);
    if (!page) return { error: "この LP は削除されています" };
    if (!v) return { error: "その版は見つかりませんでした（古い自動の保存点は消えることがあります）" };
    const actor = await lpHost.auth.actor();
    await insertLpVersion(pageId, normalizeLpDoc(current), actor, "restore");
    await lpHost.audit.record("lp.restore", { pageId: pageId, details: { title: page.title, versionId, kind: v.kind, versionAt: v.createdAt } });
    return { ok: true, doc: v.doc };
  } catch (e) {
    return fail(e);
  }
}
