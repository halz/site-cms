import "server-only";
import { autoAddToNav, initialNav, LP_NAV_MAX, parsePageRef, rebaseNavForHome } from "@/lp/core/site";
import { getLpPage, hasPublishedBefore, listLpNavPages } from "@/lp/server/store";
import { getHomeHeader, getLpSite, readLpSite, updateLpSite, updateLpSiteWith } from "@/lp/server/site";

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

/** lp-site を自動の書き込みで初めて作って、共通のヘッダー・ナビ・フッターに切り替わったとき。pages = ナビに入れたページの数(ホームを含む)/ left = 入りきらずに入れなかった公開ページの数 */
export type NavShared = { pages: number; left: number };

/**
 * lp-site が無いサイト(main で作った既存のサイト)で、公開ページが 2 つ以上あるとき、lp-site を初めて作る。
 * 公開中のページをすべてナビに入れる(ホームが先頭、あとは管理画面の並び順、上限まで)。ホームの公開中ヘッダーも同じ書き込みで写す。
 * 公開ページが 1 つ以下、または lp-site がすでにある(持ち主が「ナビ・フッター」で保存した・前に作られた。書く直前の読み直しでも確かめる)ときは何もしない(null)。
 * homeId = 付け替えたあとのホーム(省略は、いまのホーム)
 */
async function createSharedSite(homeId?: number | null): Promise<NavShared | null> {
  const { saved } = await readLpSite();
  if (saved) return null;
  const plan = initialNav(await listLpNavPages(), homeId);
  if (plan.published < 2) return null;
  const header = await getHomeHeader();
  // 書く直前に読み直して、行がすでにあれば作らない(最初の確認のあとに、持ち主が「ナビ・フッター」で保存していた場合。持ち主が保存した値を残し、呼ぶ側は既存の設定への通常の処理へ進む)
  let created = false;
  await updateLpSiteWith((current, savedNow) => {
    if (savedNow) return null;
    created = true;
    return { ...current, nav: { ...current.nav, items: plan.items }, header: current.header ?? header };
  });
  return created ? { pages: plan.pages, left: plan.left } : null;
}

/** 公開したあとの、ナビの更新の結果。added = 足したときのページの名前 / full = 足したかったがナビがいっぱいで足せなかった / shared = 共通のヘッダー・ナビ・フッターに切り替わった(画面でお知らせする) */
export type NavAfterPublish = { added: string | null; full: boolean; shared: NavShared | null };

/**
 * 公開したあとに呼ぶ。
 * - 初めて公開したページを、ナビの末尾に足す(設定の「公開したページを、自動でナビに足す」がオンのとき)。足したら added、いっぱいで足せなければ full を返す(画面でお知らせする)
 * - 共通のヘッダーが無いまま複数ページになったときは、ホームの公開中ヘッダーを写して保存する(pinSharedHeader)
 */
export async function addToNavAfterFirstPublish(pageId: number, first: boolean): Promise<NavAfterPublish> {
  const result: NavAfterPublish = { added: null, full: false, shared: null };
  // lp-site が無いサイトで、初めての公開で公開ページが 2 つ以上になったとき: 公開中のページをすべてナビに入れて作る(「ホーム + このページ」だけにしない)
  if (first) {
    result.shared = await createSharedSite();
    if (result.shared) {
      result.full = result.shared.left > 0;
      return result;
    }
  }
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

/** ホームを付け替える(または外す)前に呼ぶ。dropped = 一覧がいっぱいで、元のホームを(lp-site を新しく作ったときは、公開ページを)入れられなかったか / shared = lp-site を新しく作って、共通のヘッダー・ナビ・フッターに切り替わった */
export type NavAfterHome = { dropped: boolean; shared: NavShared | null };

/** ホームを付け替える(または外す)前に呼ぶ: 元のホームがナビから消えないよう、設定を直す */
export async function keepOldHomeInNav(change: { newHomeId: number | null }): Promise<NavAfterHome> {
  const pages = await listLpNavPages();
  const oldHome = pages.find((p) => p.isHome) ?? null;
  if (!oldHome || oldHome.id === change.newHomeId) return { dropped: false, shared: null };
  // lp-site が無いサイトで公開ページが 2 つ以上: 公開中のページをすべてナビに入れて作る(ホームの付け替えで、ナビが「新しいホーム + 前のホーム」だけにならないように)。
  // 付け替えの前なので、写すヘッダーは前のホームの公開中のもの
  const shared = await createSharedSite(change.newHomeId);
  if (shared) return { dropped: shared.left > 0, shared };
  // ホームが変わると、共通のヘッダーが無いサイトは見た目が変わる(ホームのヘッダーを使うため)。付け替えの前に、いまのホームの公開中ヘッダーを写しておく
  await pinSharedHeader({ writesSite: true });
  let dropped = false;
  await updateLpSite((current) => {
    const r = rebaseNavForHome(current, { oldHome, newHomeId: change.newHomeId });
    dropped = r.dropped;
    return r.site;
  });
  return { dropped, shared: null };
}

/** ページを削除したあと、ナビの設定からその行を外す */
export async function removeFromNav(pageId: number): Promise<void> {
  const current = await getLpSite();
  if (!current.nav.items.some((i) => parsePageRef(i.to) === pageId)) return;
  await updateLpSite((s) => ({ ...s, nav: { ...s.nav, items: s.nav.items.filter((i) => parsePageRef(i.to) !== pageId) } }));
}
