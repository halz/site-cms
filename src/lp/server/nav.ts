import "server-only";
import { autoAddToNav, LP_NAV_MAX, parsePageRef, rebaseNavForHome } from "@/lp/core/site";
import { getLpPage, hasPublishedBefore, listLpNavPages } from "@/lp/server/store";
import { getHomeHeader, getLpSite, readLpSite, updateLpSite } from "@/lp/server/site";

// ページの公開・ホームの付け替え・削除にあわせて、サイト共通のナビ(lp-site)を直す。
// 呼ぶ側(Server Action)が、このあと invalidateLpInAction() で公開ページのキャッシュを消す

/** 公開の前に呼ぶ: そのページを、これまでに公開したことがあるか(「初めて公開したとき」だけナビに足すため。公開すると履歴ができるので、公開の前に調べる) */
export const isFirstPublish = async (pageId: number): Promise<boolean> => !(await hasPublishedBefore(pageId));

/**
 * 共通のヘッダーがまだ無いまま、共通設定を使うサイト(公開ページが 2 つ以上)になるとき、その時点のホームの「公開中」のヘッダーを lp-site に写して保存する。
 * 共通設定が無いときの読み方(ホームの公開中ヘッダー → 既定)は変えない。ここで写しておくと、あとでホームを付け替えても、全ページの見た目が変わらない。
 * - 下書きは写さない(お客様に見えている見た目だけ)。ホームが無い・未公開なら何もしない
 * - すでに共通設定があるときは上書きしない(書き込みの直前に読み直した値で決める。同時に保存されても、先に入った設定を残す)
 * - lp-site がまだ無いサイト(P3 より前から公開している)は、呼ぶ側がどのみち lp-site を書くとき(writesSite)だけ写す。それ以外では lp-site を新しく作らない(公開 HTML を変えない)
 * 呼ぶ側が、このあと invalidateLpInAction() でキャッシュを消す
 */
export async function pinSharedHeader(opts: { writesSite: boolean }): Promise<boolean> {
  const { site, saved } = await readLpSite();
  if (site.header || (!saved && !opts.writesSite)) return false;
  const pages = await listLpNavPages();
  if (pages.filter((p) => p.published).length < 2) return false;
  const home = await getHomeHeader();
  if (!home) return false;
  let pinned = false;
  await updateLpSite((current) => {
    if (current.header) return current;
    pinned = true;
    return { ...current, header: home };
  });
  return pinned;
}

/** 公開したあとの、ナビの更新の結果。added = 足したときのページの名前 / full = 足したかったがナビがいっぱいで足せなかった */
export type NavAfterPublish = { added: string | null; full: boolean };

/**
 * 公開したあとに呼ぶ。
 * - 初めて公開したページを、ナビの末尾に足す(設定の「公開したページを、自動でナビに足す」がオンのとき)。足したら added、いっぱいで足せなければ full を返す(画面でお知らせする)
 * - 共通のヘッダーが無いまま複数ページになったときは、ホームの公開中ヘッダーを写して保存する(pinSharedHeader)
 */
export async function addToNavAfterFirstPublish(pageId: number, first: boolean): Promise<NavAfterPublish> {
  const result: NavAfterPublish = { added: null, full: false };
  const page = first ? await getLpPage(pageId) : null;
  if (page) {
    await updateLpSite((current) => {
      const r = autoAddToNav(current, { id: page.id, title: page.title, isHome: page.isHome });
      if (r.added) result.added = page.title;
      else if (current.nav.autoAdd && !page.isHome && current.nav.items.length >= LP_NAV_MAX && !current.nav.items.some((i) => parsePageRef(i.to) === page.id)) result.full = true;
      return r.site;
    });
  }
  await pinSharedHeader({ writesSite: first });
  return result;
}

/** ホームを付け替える(または外す)前に呼ぶ: 元のホームがナビから消えないよう、設定を直す。戻り値: 一覧がいっぱいで、元のホームを入れられなかったか */
export async function keepOldHomeInNav(change: { newHomeId: number | null }): Promise<boolean> {
  const pages = await listLpNavPages();
  const oldHome = pages.find((p) => p.isHome) ?? null;
  if (!oldHome || oldHome.id === change.newHomeId) return false;
  // ホームが変わると、共通のヘッダーが無いサイトは見た目が変わる(ホームのヘッダーを使うため)。付け替えの前に、いまのホームの公開中ヘッダーを写しておく
  await pinSharedHeader({ writesSite: true });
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
