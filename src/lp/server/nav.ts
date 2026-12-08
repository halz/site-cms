import "server-only";
import { autoAddToNav, parsePageRef, rebaseNavForHome } from "@/lp/core/site";
import { getLpPage, hasPublishedBefore, listLpNavPages } from "@/lp/server/store";
import { getLpSite, updateLpSite } from "@/lp/server/site";

// ページの公開・ホームの付け替え・削除にあわせて、サイト共通のナビ(lp-site)を直す。
// 呼ぶ側(Server Action)が、このあと invalidateLpInAction() で公開ページのキャッシュを消す

/** 公開の前に呼ぶ: そのページを、これまでに公開したことがあるか(「初めて公開したとき」だけナビに足すため。公開すると履歴ができるので、公開の前に調べる) */
export const isFirstPublish = async (pageId: number): Promise<boolean> => !(await hasPublishedBefore(pageId));

/**
 * 初めて公開したページを、ナビの末尾に足す(設定の「公開したページを、自動でナビに足す」がオンのとき)。
 * 足したときは、ナビでの名前を返す(画面でお知らせする)。足さなければ null
 */
export async function addToNavAfterFirstPublish(pageId: number, first: boolean): Promise<string | null> {
  if (!first) return null;
  const page = await getLpPage(pageId);
  if (!page) return null;
  let label: string | null = null;
  await updateLpSite((current) => {
    const r = autoAddToNav(current, { id: page.id, title: page.title, isHome: page.isHome });
    if (r.added) label = page.title;
    return r.site;
  });
  return label;
}

/** ホームを付け替える(または外す)前に呼ぶ: 元のホームがナビから消えないよう、設定を直す。戻り値: 一覧がいっぱいで、元のホームを入れられなかったか */
export async function keepOldHomeInNav(change: { newHomeId: number | null }): Promise<boolean> {
  const pages = await listLpNavPages();
  const oldHome = pages.find((p) => p.isHome) ?? null;
  if (!oldHome || oldHome.id === change.newHomeId) return false;
  let dropped = false;
  await updateLpSite((current) => {
    const r = rebaseNavForHome(current, { oldHome, newHomeId: change.newHomeId });
    dropped = r.dropped;
    return r.site;
  });
  return dropped;
}

/** ページを削除したあと、ナビの設定からその行を外す */
export async function removeFromNav(pageId: number): Promise<void> {
  const current = await getLpSite();
  if (!current.nav.items.some((i) => parsePageRef(i.to) === pageId)) return;
  await updateLpSite((s) => ({ ...s, nav: { ...s.nav, items: s.nav.items.filter((i) => parsePageRef(i.to) !== pageId) } }));
}
