"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { lpHost } from "@/lp/host/server";
import { createLpPage, deleteLpPage, findLpPageBySlug, getLpPage, listLpPages, publishLpPage, setLpHome, unpublishLpPage, updateLpPage } from "@/lp/server/store";
import { getLpSettings, saveLpSettings } from "@/lp/server/settings";
import { buildPageKindDoc, buildTemplateDoc, getPageKind, getTemplate, LP_TEMPLATE_INDUSTRIES, mycrmHint, withMycrm } from "@/lp/templates";
import { changedFields } from "@/lp/core/history";
import { clipChars } from "@/lp/core/kit";
import { availableSectionTypes, normalizeSlug, slugError, starterDoc } from "@/lp/core/doc";
import { invalidateLpInAction } from "@/lp/server/cache";
import { addToNavAfterFirstPublish, isFirstPublish, keepOldHomeInNav, removeFromNav } from "@/lp/server/nav";
import { editDeniedReason, lpAccess, requireLpEdit, requireLpPublish } from "@/lp/server/guards";
import { rememberAdminOrigin } from "@/lp/server/origin";
import { queueIndexNow } from "@/lp/server/indexnow";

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

/**
 * LP を作る。
 * - template(見本の ID)があれば、その見本から作る(サンプルの文章つき。doc.sample に作成時の指紋を残す)。無ければ、これまでどおりの基本の形
 * - home = "1" なら、ホーム(独自ドメインのトップ)にする。ホームが無いときだけ・公開できる人だけ(すでにホームがあれば何もしない)
 * - businessKind(見本の業種の名前)は、サイトの設定の「業種」が空のときだけ・公開できる人だけ入れる
 * - kind(ページの種類の ID)があれば、2 つ目以降のページとして、種類のセクションを置く。配色・書体・ヘッダーは、ホーム(無ければ最初のページ)から、この 1 回だけ写す
 * どれも無ければ、これまでと同じ動き。権限が無いときは { error } を返す(作らない)
 */
export async function createLp(_: LpFormState, fd: FormData): Promise<LpFormState> {
  // 権限が外れたときは、例外にせず理由を返す(本番では、例外の文はブラウザへ届かず「通信の状態を…」になるため)
  const access = await lpAccess();
  const denied = editDeniedReason(access);
  if (denied) return { error: denied };
  const title = text(fd, "title");
  const slug = normalizeSlug(text(fd, "slug"));
  const error = titleError(title) ?? slugError(slug);
  if (error) return { error };
  const templateId = text(fd, "template");
  const template = templateId ? getTemplate(templateId) : null;
  if (templateId && !template) return { error: "その見本は使えなくなりました。ほかのものを選んでください" };
  const kindId = text(fd, "kind");
  const pageKind = kindId ? getPageKind(kindId) : null;
  if (kindId && !pageKind) return { error: "そのページの種類は使えなくなりました。ほかのものを選んでください" };
  if (await findLpPageBySlug(slug)) return { error: `URL 名「${slug}」はすでに使われています` };
  const allowed = availableSectionTypes((await lpHost.features()).sources);
  const hint = pageKind || template ? mycrmHint(await lpHost.data.load({ live: false })) : null;
  let draft;
  if (pageKind) {
    const existing = await listLpPages();
    const homeRow = existing.find((p) => p.isHome) ?? existing[0];
    const home = homeRow ? await getLpPage(homeRow.id) : null;
    draft = buildPageKindDoc(withMycrm(pageKind, hint), home?.draft ?? null, undefined, allowed);
  } else {
    draft = template ? buildTemplateDoc(withMycrm(template, hint), undefined, allowed) : starterDoc(undefined, allowed);
  }
  const id = await createLpPage({ title, slug, draft });
  await lpHost.audit.record("lp.create", { pageId: id, details: { title, slug, ...(template ? { template: template.id } : {}), ...(pageKind ? { kind: pageKind.id } : {}) } });
  if (!pageKind && fd.get("home") === "1" && access.publish && !(await listLpPages()).some((p) => p.isHome)) {
    await setLpHome(id, true);
    await lpHost.audit.record("lp.home", { pageId: id, details: { title, slug, home: true } });
  }
  const kind = pageKind ? undefined : LP_TEMPLATE_INDUSTRIES.find((i) => i.businessKind === text(fd, "businessKind"))?.businessKind;
  if (kind && access.publish) {
    const settings = await getLpSettings();
    if (!settings.businessKind) {
      await saveLpSettings({ ...settings, businessKind: kind });
      await lpHost.audit.record("lp.settings", { pageId: null, details: { businessKind: [settings.businessKind, kind] } });
    }
  }
  refresh();
  redirect(template || pageKind ? `/admin/lp-editor/${id}?welcome=template` : `/admin/lp-editor/${id}`);
}

/** LP の名前・URL 名・検索向けのタイトルと説明。公開中の LP の URL 名を変えるのは、公開できる人だけ */
export async function saveLpInfo(id: number, _: LpFormState, fd: FormData): Promise<LpFormState> {
  const access = await requireLpEdit();
  const page = await getLpPage(id);
  if (!page) return { error: "この LP は削除されています" };
  const title = text(fd, "title");
  const slug = normalizeSlug(text(fd, "slug"));
  const meta = { title: clipChars(text(fd, "metaTitle"), 70), description: clipChars(text(fd, "metaDescription"), 200) };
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
  if (Object.keys(changes).length === 0) {
    // かんたん開設の途中のページ(下書きの目印あり)は、値が同じでも、目印を外した下書きを保存する(詳細画面からの保存では必ず外れる)。
    // page.draft は読み込み時に目印が落ちている(normalizeLpDoc)ので、そのまま書けば目印は残らない。ふつうのページの「変更なし」は書かない・記録しない
    if (!page.setup) return { ok: "変更はありません" };
    await updateLpPage(id, { title, slug, draft: { ...page.draft, meta } });
    await lpHost.audit.record("lp.update", { pageId: id, details: { title, changes: {} } });
    refresh();
    return { ok: "保存しました" };
  }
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
  const first = await isFirstPublish(id);
  await publishLpPage(id, page.draft, await lpHost.auth.actor());
  await lpHost.audit.record("lp.publish", { pageId: id, details: { title: page.title, slug: page.slug, sections: page.draft.sections.length, first: page.published == null } });
  // 初めて公開したページは、ナビの末尾に足す(設定でオンのとき)。足したら、画面でお知らせする
  const nav = await addToNavAfterFirstPublish(id, first);
  refresh();
  await queueIndexNow([{ slug: page.slug, isHome: page.isHome }]);
  // 共通のヘッダー・ナビ・フッターに切り替わったときは、そのことをお知らせする(ナビに入れたページの数と、入りきらなかった数も)
  if (nav.shared) redirect(`/admin/lp/${id}?navShared=${nav.shared.pages}&navLeft=${nav.shared.left}`);
  if (nav.added) redirect(`/admin/lp/${id}?navAdded=1`);
  // ナビがいっぱいで足せなかったときも、画面でお知らせする
  if (nav.full) redirect(`/admin/lp/${id}?navNoRoom=1`);
}

export async function unpublishLp(id: number): Promise<void> {
  await requireLpPublish();
  const page = await getLpPage(id);
  if (!page?.published) return;
  await unpublishLpPage(id);
  await lpHost.audit.record("lp.unpublish", { pageId: id, details: { title: page.title, slug: page.slug } });
  refresh();
  await queueIndexNow([{ slug: page.slug, isHome: page.isHome }]);
}

/** 独自ドメインのトップ(/)に出す LP を切り替える */
export async function setLpHomePage(id: number, on: boolean): Promise<void> {
  await requireLpPublish();
  const page = await getLpPage(id);
  if (!page || page.isHome === on) return;
  // ホームを付け替える・外すと、ナビの先頭が変わる。元のホームがナビから消えないように、先に設定を直す
  const nav = await keepOldHomeInNav({ newHomeId: on ? id : null });
  await setLpHome(id, on);
  await lpHost.audit.record("lp.home", { pageId: id, details: { title: page.title, slug: page.slug, home: on } });
  refresh();
  if (page.published) await queueIndexNow([{ slug: page.slug, isHome: true }, { slug: page.slug, isHome: false }]);
  // lp-site を新しく作って、共通のヘッダー・ナビ・フッターに切り替わったときは、そのことをお知らせする
  if (nav.shared) redirect(`/admin/lp/${id}?navShared=${nav.shared.pages}&navLeft=${nav.shared.left}&navBy=home`);
  if (nav.dropped) redirect(`/admin/lp/${id}?navFull=1`);
}

export async function deleteLp(id: number): Promise<void> {
  await requireLpPublish();
  const page = await getLpPage(id);
  if (page) {
    await deleteLpPage(id);
    await removeFromNav(id);
    await lpHost.audit.record("lp.delete", { pageId: id, details: { title: page.title, slug: page.slug, wasPublished: page.published != null } });
    refresh();
    if (page.published) await queueIndexNow([{ slug: page.slug, isHome: page.isHome }]);
  }
  // 一覧の上に「ページを削除しました。」を出す印(ページの名前は URL に入れない)
  redirect("/admin/lp?deleted=1");
}
