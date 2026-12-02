"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { lpHost } from "@/lp/host/server";
import { createLpPage, deleteLpPage, findLpPageBySlug, getLpPage, publishLpPage, setLpHome, unpublishLpPage, updateLpPage } from "@/lp/server/store";
import { changedFields } from "@/lp/core/history";
import { availableSectionTypes, normalizeSlug, slugError, starterDoc } from "@/lp/core/doc";
import { invalidateLpInAction } from "@/lp/server/cache";
import { requireLpEdit, requireLpPublish } from "@/lp/server/guards";
import { rememberAdminOrigin } from "@/lp/server/origin";

export type LpFormState = { error?: string; ok?: string } | null;

/** 管理画面と、お客様に見える公開ページ(キャッシュ)の両方を更新する */
function refresh() {
  invalidateLpInAction();
  revalidatePath("/", "layout");
}

const text = (fd: FormData, name: string) => String(fd.get(name) ?? "").trim();

function titleError(title: string): string | null {
  if (!title) return "LP の名前を入力してください";
  return title.length > 60 ? "LP の名前は 60 文字以内にしてください" : null;
}

export async function createLp(_: LpFormState, fd: FormData): Promise<LpFormState> {
  await requireLpEdit();
  const title = text(fd, "title");
  const slug = normalizeSlug(text(fd, "slug"));
  const error = titleError(title) ?? slugError(slug);
  if (error) return { error };
  if (await findLpPageBySlug(slug)) return { error: `URL 名「${slug}」はすでに使われています` };
  const id = await createLpPage({ title, slug, draft: starterDoc(undefined, availableSectionTypes(lpHost.features().sources)) });
  await lpHost.audit.record("lp.create", { pageId: id, details: { title, slug } });
  refresh();
  redirect(`/admin/lp-editor/${id}`);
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
  const changes = changedFields(
    { title: page.title, slug: page.slug, metaTitle: page.draft.meta.title, metaDescription: page.draft.meta.description },
    { title, slug, metaTitle: meta.title, metaDescription: meta.description },
  );
  if (Object.keys(changes).length === 0) return { ok: "変更はありません" };
  await updateLpPage(id, { title, slug, draft: { ...page.draft, meta } });
  await lpHost.audit.record("lp.update", { pageId: id, details: { title, changes } });
  refresh();
  return { ok: "保存しました" };
}

/** 下書きを公開する(公開中なら、公開中の内容を下書きで置き換える) */
export async function publishLp(id: number): Promise<void> {
  await requireLpPublish();
  const page = await getLpPage(id);
  if (!page) return;
  await rememberAdminOrigin();
  await publishLpPage(id, page.draft, await lpHost.auth.actor());
  await lpHost.audit.record("lp.publish", { pageId: id, details: { title: page.title, slug: page.slug, sections: page.draft.sections.length, first: page.published == null } });
  refresh();
}

export async function unpublishLp(id: number): Promise<void> {
  await requireLpPublish();
  const page = await getLpPage(id);
  if (!page?.published) return;
  await unpublishLpPage(id);
  await lpHost.audit.record("lp.unpublish", { pageId: id, details: { title: page.title, slug: page.slug } });
  refresh();
}

/** 独自ドメインのトップ(/)に出す LP を切り替える */
export async function setLpHomePage(id: number, on: boolean): Promise<void> {
  await requireLpPublish();
  const page = await getLpPage(id);
  if (!page || page.isHome === on) return;
  await setLpHome(id, on);
  await lpHost.audit.record("lp.home", { pageId: id, details: { title: page.title, slug: page.slug, home: on } });
  refresh();
}

export async function deleteLp(id: number): Promise<void> {
  await requireLpPublish();
  const page = await getLpPage(id);
  if (page) {
    await deleteLpPage(id);
    await lpHost.audit.record("lp.delete", { pageId: id, details: { title: page.title, slug: page.slug, wasPublished: page.published != null } });
    refresh();
  }
  redirect("/admin/lp");
}
