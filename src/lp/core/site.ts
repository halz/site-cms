// サイト共通の設定(複数ページのナビとフッター)。DB・画面には触らない純関数。
// 保存先は settings テーブルの key = "lp-site"(新しいテーブル・マイグレーションは足さない。読み書きは server/site.ts)。
//
// - ナビに出すページは、ページの ID(page:<id>)で持つ。URL 名(slug)を変えてもリンクが切れない。表示のときに resolveNav が URL に直す
// - ヘッダーの見た目(出す・出さない・出し方・形・色・ボタン)とフッターは、「lp-site があり、公開しているページが 2 つ以上」のとき(共通設定を使うサイト = shared)は、
//   ここ(header)に持つ共通の設定を全ページで使う。ここに無いとき(header = null)は、ホームの(公開中の)ヘッダーの設定を使い、それも無ければ既定。ページ内のリンク(doc.header.links)だけはページごと。
//   lp-site が無い・公開ページが 1 つ以下のサイトは、これまでどおりそのページの doc.header を使う(公開 HTML を変えない)
//   「共通設定を使うか」(shared)と「ページどうしのナビを出すか」(nav.mode = ナビに 2 項目以上)は別の判定。ナビの項目数では共通設定の使用を決めない
// - 公開ページが 1 つ(ナビに出るページがホームだけ)のときは、これまでと同じ「ページ内のリンク」(mode = "anchors")

import { DEFAULT_LP_HEADER, type LpHeader, type LpSiteHeader, normalizeSiteHeader, siteHeaderOf } from "./doc";
import { lineIdUrl, type LpSns, SNS_LABEL, snsAccountLinks } from "./sns";
import type { LpData } from "./sources";

// ---- 型・上限 ----

/** ナビに並べるページの上限(ホームは別。ホームを含めて 8 件) */
export const LP_NAV_MAX = 7;
/** メニューでの名前の長さ(横に並べたときの幅の上限。全角 8 字) */
export const LP_NAV_LABEL_MAX = 8;
export const LP_FOOTER_NOTE_MAX = 60;
export const DEFAULT_HOME_LABEL = "ホーム";

export type LpNavSetting = {
  /** ページへのリンク。"page:<ページの ID>" */
  to: string;
  /** メニューでの名前(空ならページの名前の先頭 8 字) */
  label: string;
};

export type LpSite = {
  nav: {
    /** pages = ページどうしのリンク(公開ページが 2 つ以上のとき)/ anchors = ページの中のリンク(いままでと同じ) */
    kind: "pages" | "anchors";
    homeLabel: string;
    items: LpNavSetting[];
    /** 初めて公開したページを、ナビの末尾に足す */
    autoAdd: boolean;
  };
  footer: { pages: boolean; hours: boolean; sns: boolean; note: string };
  /** ヘッダーの見た目の共通の設定(複数ページのとき)。null = まだ無い(ホームのヘッダーの設定を使う) */
  header: LpSiteHeader | null;
};

export type { LpSiteHeader };

export const DEFAULT_LP_SITE: LpSite = {
  nav: { kind: "pages", homeLabel: DEFAULT_HOME_LABEL, items: [], autoAdd: true },
  footer: { pages: true, hours: true, sns: true, note: "" },
  header: null,
};

// ---- ページへのリンク(page:<id>) ----

export const pageRef = (id: number): string => `page:${id}`;

/** "page:12" → 12。形が違えば null */
export function parsePageRef(v: unknown): number | null {
  if (typeof v !== "string") return null;
  const m = /^page:([1-9]\d{0,9})$/.exec(v);
  return m ? Number(m[1]) : null;
}

// ---- 読み込み(壊れた値・古い値は既定に戻す) ----

const bool = (v: unknown, d: boolean) => (typeof v === "boolean" ? v : d);
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
/** 文字数は、見た目の 1 文字(サロゲートペア・結合しない)で数える */
const clip = (v: unknown, max: number): string => (typeof v === "string" ? Array.from(v.trim()).slice(0, max).join("") : "");

export function normalizeLpSite(v: unknown): LpSite {
  const o = isObj(v) ? v : {};
  const n = isObj(o.nav) ? o.nav : {};
  const f = isObj(o.footer) ? o.footer : {};
  const seen = new Set<number>();
  const items: LpNavSetting[] = [];
  for (const raw of Array.isArray(n.items) ? n.items : []) {
    if (!isObj(raw)) continue;
    const id = parsePageRef(raw.to);
    if (id === null || seen.has(id)) continue;
    seen.add(id);
    items.push({ to: pageRef(id), label: clip(raw.label, LP_NAV_LABEL_MAX) });
  }
  const d = DEFAULT_LP_SITE;
  return {
    nav: {
      kind: n.kind === "anchors" ? "anchors" : "pages",
      homeLabel: clip(n.homeLabel, LP_NAV_LABEL_MAX) || DEFAULT_HOME_LABEL,
      items: items.slice(0, LP_NAV_MAX),
      autoAdd: bool(n.autoAdd, d.nav.autoAdd),
    },
    footer: { pages: bool(f.pages, d.footer.pages), hours: bool(f.hours, d.footer.hours), sns: bool(f.sns, d.footer.sns), note: clip(f.note, LP_FOOTER_NOTE_MAX) },
    header: normalizeSiteHeader(o.header),
  };
}

// ---- ナビを決める ----

/** ナビを決めるのに要るページの情報(ページの中身は要らない) */
export type LpNavPage = { id: number; slug: string; title: string; isHome: boolean; published: boolean };

export type LpNavItem = {
  id: number;
  label: string;
  href: string;
  /** いま開いているページ(aria-current="page") */
  current: boolean;
  home: boolean;
  /** プレビュー・編集画面だけ: まだ公開していないページ(「未公開」の札を付ける)。公開ページには出ない */
  draft?: boolean;
};

/** 横に並べられるか。md = 幅 768px から横並び / lg = 幅 1024px から横並び / menu = いつもメニューのボタンにまとめる */
export type LpNavFit = "md" | "lg" | "menu";

export type LpNavResolved = { mode: "pages" | "anchors"; items: LpNavItem[]; fit: LpNavFit };

/** LpView に渡す、サイト共通のナビとフッター(ページ 1 つだけのサイトは、渡さなくてよい・anchors を渡してもこれまでと同じ表示) */
export type LpSiteView = {
  nav: LpNavResolved;
  footer: LpSite["footer"];
  /** 共通のヘッダー・フッターを使うか(lp-site があり、公開しているページが 2 つ以上)。ナビの項目数・プレビューの未公開ページでは決まらない */
  shared: boolean;
  /** shared のときの、全ページで同じヘッダーの設定(buildSiteView が決める)。無い・null = ページの doc.header を使う */
  header?: LpSiteHeader | null;
  /** 文章の中の、このサイトのページへのリンク(page:<ID>)の行き先(ページの ID → URL)。公開ページは公開中のページだけ・プレビューと編集画面は下書きのページも。無いページへのリンクは文字だけ出す */
  pageLinks?: Readonly<Record<number, string>>;
};

/** 共通設定を使うサイトか。lp-site が保存されていて(saved)、公開しているページが 2 つ以上。公開・プレビュー・編集画面・設定画面で同じ判定を使う */
export const isSharedSite = (saved: boolean, pages: readonly Pick<LpNavPage, "published">[]): boolean => saved && pages.filter((p) => p.published).length >= 2;

/** 共通のヘッダー・フッターを使うか(buildSiteView の結果から) */
export const isMultiPage = (site: Pick<LpSiteView, "shared">): boolean => site.shared;

/** 共通のヘッダーの設定の、最後の既定(共通の設定もホームのヘッダーも無いとき) */
export const DEFAULT_SITE_HEADER: LpSiteHeader = siteHeaderOf(DEFAULT_LP_HEADER);

/**
 * 全ページで同じヘッダーの設定。共通の設定(site.header)→ ホームの(公開中の)ヘッダー(homeHeader)→ 既定、の順。
 * 公開ページ・プレビュー・編集画面・設定画面は、どれもこれを使う
 */
export const sharedHeaderOf = (site: Pick<LpSite, "header">, homeHeader: LpSiteHeader | null): LpSiteHeader => site.header ?? homeHeader ?? DEFAULT_SITE_HEADER;

/**
 * LpView・編集画面に渡す、サイト共通のナビ・フッター・ヘッダーを決める。
 * saved = lp-site(settings の 1 行)が保存されているか。homeHeader = ホームの公開中の doc.header(共通の設定がまだ無いときだけ使う。無ければ null)。
 * pages のうち公開しているものの数で shared を決める(プレビューの未公開ページはナビに並べても数えない)
 */
export function buildSiteView(site: LpSite, pages: readonly LpNavPage[], currentPageId: number | null, opts: { saved: boolean; preview?: boolean; homeHeader?: LpSiteHeader | null }): LpSiteView {
  const nav = resolveNav(site, pages, currentPageId, { preview: opts.preview });
  const shared = isSharedSite(opts.saved, pages);
  return { nav, footer: site.footer, shared, header: shared ? sharedHeaderOf(site, opts.homeHeader ?? null) : null, pageLinks: pageLinkMap(pages, { preview: opts.preview }) };
}

/** そのページを描くときのヘッダーの設定: 複数ページなら共通の設定(ページ内のリンクだけページの値)、そうでなければページの doc.header そのまま */
export function headerFor(doc: { header: LpHeader }, site?: Pick<LpSiteView, "header"> | null): LpHeader {
  return site?.header ? { ...site.header, links: doc.header.links } : doc.header;
}

/**
 * ヘッダーのナビを横に並べられる数と文字の目安。画面の幅は CSS のコンテナクエリが見るので、ここでは数と字数だけで決める。
 * 実際の書体で、5 配色・2 書体・予約ボタン・電話・営業時間をすべて出した状態ではみ出さない値を、ブラウザで測って決めた(src/lp/README.md)
 */
export const NAV_FIT_LIMITS = {
  md: { count: 4, chars: 16 },
  lg: { count: 6, chars: 30 },
} as const;

/** 字数(全角 1・半角 0.5 で数えて切り上げる) */
export function navTextWidth(label: string): number {
  let w = 0;
  for (const ch of label) w += /[ -~｡-ﾟ]/.test(ch) ? 0.5 : 1;
  return Math.ceil(w);
}

export function navFit(labels: readonly string[]): LpNavFit {
  const count = labels.length;
  const chars = labels.reduce((s, l) => s + navTextWidth(l), 0);
  if (count <= NAV_FIT_LIMITS.md.count && chars <= NAV_FIT_LIMITS.md.chars) return "md";
  if (count <= NAV_FIT_LIMITS.lg.count && chars <= NAV_FIT_LIMITS.lg.chars) return "lg";
  return "menu";
}

const pageHref = (p: Pick<LpNavPage, "id" | "slug" | "isHome">, preview: boolean) => (preview ? `/admin/lp-preview/${p.id}` : p.isHome ? "/" : `/${p.slug}`);
/**
 * 文章の中のページへのリンク(page:<ID>)の行き先。ナビと同じ形: 公開ページでは / か /<URL 名>(公開中のページだけ)、プレビュー・編集画面では /admin/lp-preview/<ID>(下書きのページも)。
 * ここに無い(消えた・未公開の)ページへのリンクは、表示のとき文字だけになる(resolvePageLinks)
 */
export function pageLinkMap(pages: readonly LpNavPage[], opts: { preview?: boolean } = {}): Record<number, string> {
  const preview = opts.preview === true;
  const out: Record<number, string> = {};
  for (const p of pages) if (preview || p.published) out[p.id] = pageHref(p, preview);
  return out;
}

/** 名前が空のときの、メニューでの名前(ページの名前の先頭 8 字) */
export const shortTitle = (title: string) => clip(title, LP_NAV_LABEL_MAX);

/**
 * ナビに出すページを決める。
 * - 公開しているページだけ(preview = true のときは下書きのページも並べ、draft の印を付ける)
 * - ホーム(公開中の isHome)が先頭。ホームがまだ・もう公開されていなければ出さない
 * - そのあとに、設定の並びで、存在して公開中のページ(消えたページ・下書きは捨てる。同じページは 1 回だけ)
 * - ナビに出るページが 2 つ以上で、設定が「ページどうしのリンク」のときだけ mode = "pages"。それ以外は "anchors"(これまでと同じ)
 * - current = currentPageId のページ。ナビに無いページを開いているときは、どれも current ではない
 */
export function resolveNav(site: LpSite, pages: readonly LpNavPage[], currentPageId: number | null, opts: { preview?: boolean } = {}): LpNavResolved {
  const preview = opts.preview === true;
  const eligible = (p: LpNavPage) => preview || p.published;
  const byId = new Map(pages.map((p) => [p.id, p]));
  const items: LpNavItem[] = [];
  const seen = new Set<number>();
  const push = (p: LpNavPage, label: string, home: boolean) => {
    seen.add(p.id);
    items.push({ id: p.id, label, href: pageHref(p, preview), current: p.id === currentPageId, home, ...(preview && !p.published ? { draft: true } : {}) });
  };
  const home = pages.find((p) => p.isHome && eligible(p));
  if (home) push(home, site.nav.homeLabel, true);
  for (const it of site.nav.items.slice(0, LP_NAV_MAX)) {
    const id = parsePageRef(it.to);
    const p = id === null ? undefined : byId.get(id);
    if (!p || !eligible(p) || seen.has(p.id)) continue;
    push(p, it.label.trim() || shortTitle(p.title), false);
  }
  const mode = site.nav.kind === "pages" && items.length >= 2 ? "pages" : "anchors";
  return { mode, items, fit: navFit(items.map((i) => i.label)) };
}

// ---- 設定を重ねる(同時に保存したとき) ----

/**
 * 保存の直前に読み直した値(current)に、画面で変えた分(base → next)を重ねる。後に保存した人が勝つが、
 * 画面を開いたあとに別の人が足したページ(base にも next にも無いもの)は落とさない。
 * - 一覧: next の並び・名前を使い、画面で外したもの(base にあって next に無い)は current からも外す。base にも next にも無く current にだけあるものは末尾に残す
 * - ほかの値: 画面で変えた値(base と next が違う)だけを上書きする。変えていない値は current のまま
 */
export function mergeSite(current: LpSite, base: LpSite, next: LpSite): LpSite {
  const pick = <T,>(c: T, b: T, n: T): T => (JSON.stringify(b) === JSON.stringify(n) ? c : n);
  const baseIds = new Set(base.nav.items.map((i) => i.to));
  const nextIds = new Set(next.nav.items.map((i) => i.to));
  const items: LpNavSetting[] = [...next.nav.items];
  for (const c of current.nav.items) if (!baseIds.has(c.to) && !nextIds.has(c.to)) items.push(c);
  const itemsChanged = JSON.stringify(base.nav.items) !== JSON.stringify(next.nav.items);
  return normalizeLpSite({
    nav: {
      kind: pick(current.nav.kind, base.nav.kind, next.nav.kind),
      homeLabel: pick(current.nav.homeLabel, base.nav.homeLabel, next.nav.homeLabel),
      items: itemsChanged ? items : current.nav.items,
      autoAdd: pick(current.nav.autoAdd, base.nav.autoAdd, next.nav.autoAdd),
    },
    footer: {
      pages: pick(current.footer.pages, base.footer.pages, next.footer.pages),
      hours: pick(current.footer.hours, base.footer.hours, next.footer.hours),
      sns: pick(current.footer.sns, base.footer.sns, next.footer.sns),
      note: pick(current.footer.note, base.footer.note, next.footer.note),
    },
    header: pick(current.header, base.header, next.header),
  });
}

// ---- ナビの自動更新 ----

/** ページがナビに入っているか(ホームは常に入っている)。ナビの設定に残っている行も数える */
export function navUse(site: LpSite, pages: readonly LpNavPage[], pageId: number): { home: boolean; inItems: boolean; label: string | null } {
  const p = pages.find((x) => x.id === pageId);
  const it = site.nav.items.find((i) => parsePageRef(i.to) === pageId);
  return { home: Boolean(p?.isHome), inItems: Boolean(it), label: it ? it.label.trim() || (p ? shortTitle(p.title) : null) : null };
}

/**
 * 非公開・削除の前に確かめる「ナビでの名前」。ナビに出ていなければ null。
 * ホームは、公開しているページがほかにもあり、ナビが「ページの一覧」のときだけナビに出る
 */
export function navLabelFor(site: LpSite, pages: readonly LpNavPage[], pageId: number): string | null {
  const use = navUse(site, pages, pageId);
  if (use.home) return pages.some((p) => p.published && p.id !== pageId) && site.nav.kind === "pages" ? site.nav.homeLabel : null;
  return use.inItems && site.nav.kind === "pages" ? use.label : null;
}

/**
 * 初めて公開したページをナビの末尾に足す(autoAdd がオンで、ホームでなく、まだ入っておらず、7 件に満たないとき)。
 * 戻り値: 足したか(足したら、画面でお知らせする)
 */
export function autoAddToNav(site: LpSite, page: Pick<LpNavPage, "id" | "title" | "isHome">): { site: LpSite; added: boolean } {
  if (!site.nav.autoAdd || page.isHome) return { site, added: false };
  if (site.nav.items.length >= LP_NAV_MAX || site.nav.items.some((i) => parsePageRef(i.to) === page.id)) return { site, added: false };
  return { site: { ...site, nav: { ...site.nav, items: [...site.nav.items, { to: pageRef(page.id), label: "" }] } }, added: true };
}

/**
 * lp-site を自動の書き込み(初めての公開・ホームの付け替え)で初めて作るときの、ナビの行。
 * main で作ったサイト(公開ページが 2 つ以上あるのに lp-site が無い)で、ナビが「ホーム + 1 ページ」だけになり、ほかの公開ページへ行けなくなるのを防ぐ。
 * - 公開中のページをすべて入れる。ホームは先頭に自動で出るので、行には入れない(homeId を渡さなければ、pages の中の isHome のページ)。
 * - 並びは pages の並び(管理画面のページ一覧の順)。LP_NAV_MAX を超えるぶんは入れず、left に数を返す(画面でお知らせする)
 * - published = 公開中のページの数(ホームを含む)。pages = ナビに出るページの数(ホームが公開中ならそれも含む)
 */
export function initialNav(pages: readonly LpNavPage[], homeId?: number | null): { items: LpNavSetting[]; published: number; pages: number; left: number } {
  const home = homeId === undefined ? (pages.find((p) => p.isHome)?.id ?? null) : homeId;
  const live = pages.filter((p) => p.published);
  const rest = live.filter((p) => p.id !== home);
  const items = rest.slice(0, LP_NAV_MAX).map((p) => ({ to: pageRef(p.id), label: "" }));
  return { items, published: live.length, pages: items.length + (live.some((p) => p.id === home) ? 1 : 0), left: rest.length - items.length };
}

/**
 * lp-site を初めて作って、共通のヘッダー・ナビ・フッターに切り替わったときの、画面のお知らせの文(直す場所の「ナビ・フッター」へのリンクは、画面が後ろに付ける: 「変更は「ナビ・フッター」で」)。
 * 何が変わったか(全ページのヘッダーとフッターが共通になった・ナビに公開中のページを入れた)と、入りきらなかったページがあればその数
 */
export function sharedNoticeText(by: "publish" | "home", s: { pages: number; left: number }): string {
  const head = by === "home" ? "ホームを付け替えました。" : "公開しました。";
  const left = s.left > 0 ? `入りきらない ${s.left} ページは、ナビに入れていません。` : "";
  return `${head}全ページのヘッダーとフッターが共通になり、ナビに公開中の ${s.pages} ページを入れました。${left}`;
}

/**
 * ホームを付け替える(または外す)とき、ナビから消えるページが出ないようにする。
 * ナビの先頭は常に「いまのホーム」なので、そのままだと元のホームがナビから消える。元のホームを、新しいホームがいた位置(新しいホームが一覧に無ければ先頭)に入れる。
 * 一覧が 7 件でいっぱいで入らないときだけ、元のホームは外れる(dropped = true)
 */
export function rebaseNavForHome(site: LpSite, change: { oldHome: Pick<LpNavPage, "id" | "title"> | null; newHomeId: number | null }): { site: LpSite; dropped: boolean } {
  const { oldHome, newHomeId } = change;
  if (!oldHome || oldHome.id === newHomeId) return { site, dropped: false };
  const oldRef = pageRef(oldHome.id);
  const items = site.nav.items.filter((i) => i.to !== oldRef);
  const entry: LpNavSetting = { to: oldRef, label: shortTitle(oldHome.title) };
  const at = newHomeId === null ? -1 : items.findIndex((i) => parsePageRef(i.to) === newHomeId);
  let dropped = false;
  if (at >= 0) {
    // 新しいホームは先頭に出るので、その行を元のホームに入れ替える
    items.splice(at, 1, entry);
  } else if (items.length < LP_NAV_MAX) {
    items.unshift(entry);
  } else {
    dropped = true;
  }
  return { site: { ...site, nav: { ...site.nav, items } }, dropped };
}

// ---- フッター ----

/** フッターの SNS。Instagram は今までどおりアイコン、ほかは名前の文字のバッジ(会社のロゴは使わない) */
export type LpFooterSns = { kind: "instagram" | "x" | "youtube" | "tiktok" | "facebook" | "threads" | "line"; label: string; href: string };

/** フッターに出す中身(出すものだけが入る。pages / sns / hours が null・空なら、その塊は出さない) */
export type LpFooterContent = {
  name: string;
  note: string;
  address: string;
  phone: string;
  hours: string | null;
  pages: LpNavItem[] | null;
  sns: LpFooterSns[];
};

export type LpFooterForm = "rich" | "split" | "simple" | "name";

/** 営業時間の表示(例: 「10:00〜19:00・火曜定休」) */
export function hoursText(shop: Pick<LpData["shop"], "openMin" | "closeMin" | "closedWeekdays">): string {
  const hm = (m: number) => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`;
  const days = ["日", "月", "火", "水", "木", "金", "土"];
  const closed = [...shop.closedWeekdays].sort((a, b) => a - b).map((d) => days[d]).filter(Boolean);
  return `${hm(shop.openMin)}〜${hm(shop.closeMin)}${closed.length ? `・${closed.join("・")}曜定休` : ""}`;
}

/** お店の営業時間が入っているか(開店より閉店が遅い) */
export const hasShopHours = (shop: Pick<LpData["shop"], "openMin" | "closeMin">) => shop.closeMin > shop.openMin;

export type FooterData = { shop: LpData["shop"]; instagram: { profileUrl: string } | null; sns?: LpSns | null };

/**
 * フッターの中身を決める(ページ一覧は、ページ間のナビのときだけ)。出すものが何も無ければ null(フッターごと出さない)。
 * 店舗情報が空でも、ページ一覧・SNS・ひとことがあれば出す
 */
export function resolveFooter(f: LpSite["footer"], nav: LpNavResolved, data: FooterData): LpFooterContent | null {
  const shop = data.shop;
  const pages = f.pages && nav.mode === "pages" && nav.items.length >= 2 ? nav.items : null;
  // Instagram(従来どおり)→ 設定の「SNS・連絡先」に登録したアカウント(X・YouTube・TikTok・Facebook・Threads・LINE の順)
  const sns: LpFooterSns[] = [];
  if (f.sns) {
    if (data.instagram?.profileUrl) sns.push({ kind: "instagram", label: "Instagram", href: data.instagram.profileUrl });
    for (const l of snsAccountLinks(data.sns)) sns.push(l);
    if (data.sns?.lineId) sns.push({ kind: "line", label: SNS_LABEL.line, href: lineIdUrl(data.sns.lineId) });
  }
  const c: LpFooterContent = {
    name: shop.name.trim(),
    note: f.note.trim(),
    address: shop.address.trim(),
    phone: shop.phone.trim(),
    hours: f.hours && hasShopHours(shop) && (shop.name.trim() || shop.address.trim() || shop.phone.trim()) ? hoursText(shop) : null,
    pages,
    sns,
  };
  return c.name || c.note || c.address || c.phone || c.pages || c.sns.length ? c : null;
}

/** 店舗情報の塊(B)・ページ一覧(C)・SNS(D)のうち中身のあるものの数で、形を決める(管理画面で形は選ばせない) */
export function footerForm(c: LpFooterContent): LpFooterForm {
  const blocks = [Boolean(c.address || c.phone || c.hours), c.pages !== null, c.sns.length > 0].filter(Boolean).length;
  return blocks >= 3 ? "rich" : blocks === 2 ? "split" : blocks === 1 ? "simple" : "name";
}
