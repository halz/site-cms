"use server";

import { revalidatePath, updateTag } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auditActor } from "@/lib/auth";
import { audit } from "@/lib/data/audit";
import { createLpPage, deleteLpPage, findLpPageBySlug, getLpPage, LP_CACHE_TAG, publishLpPage, setLpHome, unpublishLpPage, updateLpPage } from "@/lib/data/lp";
import { diffFields } from "@/lib/domain/audit";
import { normalizeSlug, slugError, starterDoc } from "@/lib/domain/lp";
import { isLpHost } from "@/lib/domain/lp-host";
import { requireLpEdit, requireLpPublish } from "@/lib/lp/auth";
import { getLpSettings, lpHosts, saveLpSettings } from "@/lib/lp/settings";

export type LpFormState = { error?: string; ok?: string } | null;

/** 管理画面と、お客様に見える公開ページ(キャッシュ)の両方を更新する */
function refresh() {
  updateTag(LP_CACHE_TAG);
  revalidatePath("/", "layout");
}

const text = (fd: FormData, name: string) => String(fd.get(name) ?? "").trim();

function titleError(title: string): string | null {
  if (!title) return "LP の名前を入力してください";
  return title.length > 60 ? "LP の名前は 60 文字以内にしてください" : null;
}

/**
 * 管理画面の URL を覚えておく。独自ドメインの LP から Web 予約へ移るとき、このドメインの /book へ案内するため
 * (公開の操作は必ず管理画面のドメインから行うので、そのときのアクセス先を使う)
 */
async function rememberAdminOrigin() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  if (!host || isLpHost(host, lpHosts())) return;
  const origin = `${h.get("x-forwarded-proto") ?? "https"}://${host}`;
  const s = await getLpSettings();
  if (s.adminOrigin !== origin) await saveLpSettings({ ...s, adminOrigin: origin });
}

export async function createLp(_: LpFormState, fd: FormData): Promise<LpFormState> {
  await requireLpEdit();
  const title = text(fd, "title");
  const slug = normalizeSlug(text(fd, "slug"));
  const error = titleError(title) ?? slugError(slug);
  if (error) return { error };
  if (await findLpPageBySlug(slug)) return { error: `URL 名「${slug}」はすでに使われています` };
  const id = await createLpPage({ title, slug, draft: starterDoc() });
  await audit("lp.create", { targetType: "lp", targetId: id, details: { title, slug } });
  refresh();
  redirect(`/lp/${id}`);
}

/** LP の名前・URL 名・検索向けのタイトルと説明。公開中の LP の URL 名を変えるのは、公開できる人だけ */
export async function saveLpInfo(id: number, _: LpFormState, fd: FormData): Promise<LpFormState> {
  const access = await requireLpEdit();
  const page = await getLpPage(id);
  if (!page) return { error: "この LP は削除されています" };
  const title = text(fd, "title");
  const slug = normalizeSlug(text(fd, "slug"));
  const meta = { title: text(fd, "metaTitle").slice(0, 70), description: text(fd, "metaDescription").slice(0, 200) };
  const error = titleError(title) ?? slugError(slug);
  if (error) return { error };
  if (slug !== page.slug) {
    if (page.published && !access.publish) return { error: "公開中の LP の URL 名を変えるには、LP を公開する権限が必要です" };
    if (await findLpPageBySlug(slug)) return { error: `URL 名「${slug}」はすでに使われています` };
  }
  const changes = diffFields(
    { title: page.title, slug: page.slug, metaTitle: page.draft.meta.title, metaDescription: page.draft.meta.description },
    { title, slug, metaTitle: meta.title, metaDescription: meta.description },
  );
  if (Object.keys(changes).length === 0) return { ok: "変更はありません" };
  await updateLpPage(id, { title, slug, draft: { ...page.draft, meta } });
  await audit("lp.update", { targetType: "lp", targetId: id, details: { title, changes } });
  refresh();
  return { ok: "保存しました" };
}

/** 下書きを公開する(公開中なら、公開中の内容を下書きで置き換える) */
export async function publishLp(id: number): Promise<void> {
  await requireLpPublish();
  const page = await getLpPage(id);
  if (!page) return;
  await rememberAdminOrigin();
  await publishLpPage(id, page.draft, await auditActor());
  await audit("lp.publish", { targetType: "lp", targetId: id, details: { title: page.title, slug: page.slug, sections: page.draft.sections.length, first: page.published == null } });
  refresh();
}

export async function unpublishLp(id: number): Promise<void> {
  await requireLpPublish();
  const page = await getLpPage(id);
  if (!page?.published) return;
  await unpublishLpPage(id);
  await audit("lp.unpublish", { targetType: "lp", targetId: id, details: { title: page.title, slug: page.slug } });
  refresh();
}

/** 独自ドメインのトップ(/)に出す LP を切り替える */
export async function setLpHomePage(id: number, on: boolean): Promise<void> {
  await requireLpPublish();
  const page = await getLpPage(id);
  if (!page || page.isHome === on) return;
  await setLpHome(id, on);
  await audit("lp.home", { targetType: "lp", targetId: id, details: { title: page.title, slug: page.slug, home: on } });
  refresh();
}

export async function deleteLp(id: number): Promise<void> {
  await requireLpPublish();
  const page = await getLpPage(id);
  if (page) {
    await deleteLpPage(id);
    await audit("lp.delete", { targetType: "lp", targetId: id, details: { title: page.title, slug: page.slug, wasPublished: page.published != null } });
    refresh();
  }
  redirect("/lp");
}
