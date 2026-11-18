"use server";

import { updateTag } from "next/cache";
import { auditActor } from "@/lib/auth";
import { audit } from "@/lib/data/audit";
import { countLpAssets, getLpPage, hasRecentAudit, insertLpAsset, LP_CACHE_TAG, publishLpPage, saveLpDraftIfUnchanged } from "@/lib/data/lp";
import { type LpDoc, lpImageProblem, normalizeLpDoc, sniffImageType } from "@/lib/domain/lp";
import { requireLpEdit } from "@/lib/lp/auth";
import { rememberAdminOrigin } from "@/lib/lp/origin";

export type SaveResult = { ok: true; updatedAt: string } | { conflict: true } | { error: string };

/** 自動保存の監査ログは、同じ人・同じ LP について 30 分に 1 件にまとめる */
const EDIT_AUDIT_WINDOW_MS = 30 * 60 * 1000;

const fail = (e: unknown): { error: string } => ({ error: e instanceof Error ? e.message : "保存できませんでした" });

/** 下書きの自動保存。base = 編集画面が最後に読んだ・保存した updatedAt(ほかの画面で先に保存されていたら conflict) */
export async function saveDraft(id: number, doc: LpDoc, base: string): Promise<SaveResult> {
  try {
    await requireLpEdit();
    const draft = normalizeLpDoc(doc);
    const r = await saveLpDraftIfUnchanged(id, draft, base);
    if (r === "conflict") return { conflict: true };
    if (r === "missing") return { error: "この LP は削除されています" };
    const actor = await auditActor();
    if (!(await hasRecentAudit("lp.edit", id, actor, new Date(Date.now() - EDIT_AUDIT_WINDOW_MS).toISOString()))) {
      const page = await getLpPage(id);
      await audit("lp.edit", { targetType: "lp", targetId: id, details: { title: page?.title, sections: draft.sections.length } });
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
    const at = await publishLpPage(id, draft, await auditActor());
    await audit("lp.publish", { targetType: "lp", targetId: id, details: { title: page.title, slug: page.slug, sections: draft.sections.length, first: page.published == null } });
    updateTag(LP_CACHE_TAG);
    return { ok: true, updatedAt: at };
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
    await audit("lp.image", { targetType: "lp", targetId: id, details: { title: page.title, size: bytes.length } });
    return { ok: true, url };
  } catch (e) {
    return fail(e);
  }
}
