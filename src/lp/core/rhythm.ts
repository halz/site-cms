// 余白と帯のリズム(段階 2C 前半 = P6a)。スカスカ防止ルールのうち、セクションの上下の余白(内容の量で補正)・背景色の帯・メインビジュアルの直後の詰めを決める純関数。
// 仕様: design/design-spec.md 3.1(余白)・3.3(帯)。参考実装: design/reference/build-samples.mjs の assignBands(入出力は同じ)。
// 決めるのはサーバーで、表示のたびに計算する(保存する値は無い。スクリプトも使わない)。公開ページ・プレビュー・編集画面が同じ関数を使う。
// 数える内容は「お客様に見える内容」(公開ページの描き方と同じ。空の項目・非表示のセクション・何も出ないセクションは数えず、隣の判定にも入れない)。
// 結果は、セクションの要素の data-lp-size / data-lp-band / data-lp-merge / data-lp-compact になり、値は lp-style.css が(密度のトークンから)決める。

import type { LpData, LpSection } from "./doc";
import { staffForLp } from "./doc";
import { resolveContacts } from "./contacts";
import { phoneDigits } from "./phone";
import { richPlain } from "./rich";
import { planChapters } from "./chapters";
import { areaShown } from "@/lp/sections/industry/area/def";
import { clientsFilled } from "@/lp/sections/industry/clients/def";
import { notesFilled } from "@/lp/sections/industry/notes/def";
import { serviceFilled } from "@/lp/sections/industry/service/def";
import { timelineChars, timelineFilled } from "@/lp/sections/industry/timeline/def";
import { worksFilled } from "@/lp/sections/industry/works/def";
import { visibleNews } from "@/lp/sections/core/news/def";
import { shownPriceCategories } from "@/lp/sections/core/price/def";
import { PLACES_REVIEW_COUNT, pickReviews, type ReviewsProps } from "@/lp/sections/social/reviews/def";
import { showableSnsItems } from "./sns";

// ---- 数え方 ----

/** セクション 1 つの「内容の量」。items = 項目の数 / chars = 本文の字数(太字・リンクの記号は数えない) / media = 写真・地図など画像の面 / table = 表・行の並び(メニュー・料金・基本情報・アクセス) */
export type LpMetrics = {
  /** 公開ページに何か出るか(出ないセクションは、判定の対象から外す) */
  rendered: boolean;
  items: number;
  chars: number;
  media: boolean;
  table: boolean;
};

export type LpSize = "s" | "m" | "l";
export type LpBandId = "a" | "b";

/** 短い: 項目 3 以下 かつ 本文 160 字以下 かつ 写真・表なし(3.1) */
export const SHORT_MAX_ITEMS = 3;
export const SHORT_MAX_CHARS = 160;
/** 長い: 項目 6 以上、または表・メニューの行が 8 以上(3.1) */
export const LONG_MIN_ITEMS = 6;
export const LONG_MIN_ROWS = 8;
/** 帯の割り当てをするのに要る、普通のセクションの数(これ以下は全部 a。3.3 の 7) */
export const BAND_MIN_PLAIN = 4;

/** 文字数: 太字・リンクの記号を外した、見える文字の数(前後の空白は数えない) */
export const plainLength = (v: string): number => richPlain(v).trim().length;
/** 装飾できない文章(質問・札・Google の口コミ・数字の補足・スタッフの紹介文)の文字数: そのまま数える(* や [ ] は、書いたとおり画面に出る) */
export const literalLength = (v: string): number => v.trim().length;
/** 太字・リンクを使える文章(def.ts の rich)の合計 / 装飾できない文章の合計。表示と同じ扱いにするため、欄ごとに使い分ける */
const sum = (xs: readonly string[]): number => xs.reduce((n, v) => n + plainLength(v), 0);
const sumLiteral = (xs: readonly string[]): number => xs.reduce((n, v) => n + literalLength(v), 0);

const NONE: LpMetrics = { rendered: false, items: 0, chars: 0, media: false, table: false };
const m = (items: number, chars: number, extra: Partial<Pick<LpMetrics, "media" | "table">> = {}): LpMetrics => ({ rendered: true, items, chars, media: false, table: false, ...extra });

/** Google の口コミを出すセクション(「Google の口コミ」・引用を選んだ「お客様の声」)の内容の量 */
function googleMetrics(data: LpData, sort: ReviewsProps["sort"], count: number): LpMetrics {
  const g = data.googleReviews;
  // Places の道: 中身はブラウザがあとで取る。見出しとリンクはいつも出るので、「出る」と数える
  if (g?.via === "places") return m(Math.min(count, PLACES_REVIEW_COUNT), 0);
  const xs = g ? pickReviews(g.items, sort, count) : [];
  return xs.length ? m(xs.length, sumLiteral(xs.map((x) => x.text))) : NONE;
}

/**
 * 内容の量を数える(27 種類)。数え方の表は src/lp/README.md「余白と帯」。
 * 編集画面も同じ数え方(編集画面だけ見える空の案内・空の項目は数えない)
 */
export function sectionMetrics(s: LpSection, data: LpData): LpMetrics {
  switch (s.type) {
    case "hero":
      // メインビジュアルは自分の高さ・余白を持つ(短い・長いの区分は使わない。写真・図形の面として通常にしておく)
      return m(0, 0, { media: true });
    case "concept":
      return m(0, plainLength(s.props.body), { media: s.variant === "photo" });
    case "reasons": {
      const xs = s.props.items.filter((x) => x.title.trim() || x.body.trim());
      return xs.length ? m(xs.length, sum(xs.map((x) => x.body))) : NONE;
    }
    case "menu": {
      const n = data.menus.filter((x) => !s.props.hiddenMenuIds.includes(x.id)).length;
      return m(n, 0, { table: s.variant !== "cards" && n > 0 });
    }
    case "campaign": {
      const promos = s.props.showPromotions ? data.promotions.filter((x) => !s.props.hiddenPromotionIds.includes(x.id)).length : 0;
      return m(promos, plainLength(s.props.body), { media: s.variant === "image" });
    }
    case "staff": {
      const xs = staffForLp(s.props, data.staff);
      return xs.length ? m(xs.length, sumLiteral(xs.map((x) => x.bio)), { media: xs.some((x) => x.photo) }) : NONE;
    }
    case "gallery":
      return s.props.images.length ? m(s.props.images.length, 0, { media: true }) : NONE;
    case "instagram": {
      const posts = (data.instagram?.posts ?? []).slice(0, s.props.count).length;
      const followOnly = Boolean(data.instagram) && s.props.showButton && s.props.buttonLabel.trim() !== "";
      return posts || followOnly ? m(posts, 0, { media: posts > 0 }) : NONE;
    }
    case "sns": {
      // 公開ページに出る項目(URL が読めるもの・LINE は登録があるもの)。埋め込むのは、案 B 以外
      const xs = showableSnsItems(s.props.items, data.sns, data.contacts);
      return xs.length ? m(xs.length, 0, { media: s.variant !== "links" && xs.some((x) => x.embed !== null) }) : NONE;
    }
    case "reviews":
      return googleMetrics(data, s.props.sort, s.props.count);
    case "map":
      return data.map.embedUrl || data.map.directionsUrl ? m(1, 0, { media: Boolean(data.map.embedUrl) }) : NONE;
    case "voices": {
      if (s.props.source === "google") return googleMetrics(data, "rating", s.props.googleCount ?? 3);
      const xs = s.props.items.filter((x) => x.text.trim());
      return xs.length ? m(xs.length, sum(xs.map((x) => x.text))) : NONE;
    }
    case "faq": {
      const xs = s.props.items.filter((x) => x.q.trim());
      // 開いて読む(accordion)は、閉じた状態で見える質問だけ。すべて表示は答えも
      // 質問は装飾できない(そのままの文字数)・答えは太字・リンクの記号を除いた文字数
      return xs.length ? m(xs.length, xs.reduce((n, x) => n + literalLength(x.q) + (s.variant === "accordion" ? 0 : plainLength(x.a)), 0)) : NONE;
    }
    case "access": {
      const { shop } = data;
      const rows = (shop.address.trim() ? 1 : 0) + (phoneDigits(shop.phone) !== "" ? 1 : 0) + (s.props.showHours ? 1 + (shop.closedWeekdays.length ? 1 : 0) : 0);
      const map = s.props.showMap && Boolean(data.map.embedUrl || data.map.directionsUrl);
      return m(rows, 0, { media: map, table: rows > 0 });
    }
    case "cta":
      return m(0, plainLength(s.props.body));
    case "price": {
      // 表示と同じ行(品名が空でない行。価格の有無は見ない)を数える(shownPriceCategories は表示も使う)
      const rows = shownPriceCategories(s.props.categories).reduce((n, c) => n + c.rows.length, 0);
      return rows ? m(rows, 0, { table: true, media: s.variant === "photo" }) : NONE;
    }
    case "info": {
      // 店舗情報から自動で入る行(住所・電話は空なら出ない / 営業時間はいつも / 定休日は設定があるとき)
      const shopRows = s.props.shopRows ? (data.shop.address.trim() ? 1 : 0) + (phoneDigits(data.shop.phone) !== "" ? 1 : 0) + 1 + (data.shop.closedWeekdays.length ? 1 : 0) : 0;
      const n = shopRows + s.props.rows.filter((r) => r.value.trim()).length;
      return n ? m(n, 0, { table: true, media: s.variant === "panel" }) : NONE;
    }
    case "stats": {
      const xs = s.props.items.filter((x) => x.value.trim());
      return xs.length ? m(xs.length, sumLiteral(xs.map((x) => x.caption)), { media: s.variant === "photo" && Boolean(s.props.image) }) : NONE;
    }
    case "flow": {
      const xs = s.props.steps.filter((x) => x.title.trim() || x.body.trim());
      return xs.length ? m(xs.length, sum(xs.map((x) => x.body)), { media: s.variant === "photo" && xs.some((x) => x.image) }) : NONE;
    }
    case "people": {
      const xs = s.props.items.filter((x) => x.name.trim());
      return xs.length ? m(xs.length, sum(xs.map((x) => x.bio)) + sumLiteral(xs.flatMap((x) => x.facts)), { media: xs.some((x) => x.photo) }) : NONE;
    }
    case "news": {
      const xs = visibleNews(s.props, data.today, s.variant === "cards" ? 4 : 5);
      // 0 件でも Instagram があれば誘導の帯が出る(1 項目)
      if (!xs.length) return data.instagram ? m(1, 0) : NONE;
      return m(xs.length, sum(xs.map((x) => x.item.body)), { media: s.variant === "latest" && Boolean(xs[0].item.image) });
    }
    case "contact": {
      const links = new Set(resolveContacts(data).map((l) => l.id));
      const n = s.props.methods.filter((x) => links.has(x.ref)).length;
      return n ? m(n, 0, { media: s.variant === "split" && Boolean(s.props.image) }) : NONE;
    }
    // 業種向け(P7a): 表示と同じ判定(各 def.ts の *Filled・areaShown)で数える。どれも自分の色(強調色の帯)は持たない
    case "service": {
      const xs = s.props.items.filter(serviceFilled);
      return xs.length ? m(xs.length, sum(xs.map((x) => x.desc)), { media: s.variant === "photo" && xs.some((x) => x.image) }) : NONE;
    }
    case "notes": {
      const xs = s.props.items.filter(notesFilled);
      return xs.length ? m(xs.length, sum(xs.map((x) => x.body))) : NONE;
    }
    case "area": {
      // 項目 = 地名のある(出る)グループの数 / 字数 = 地名の字数(同じ名前を 1 つにまとめたあと)
      const gs = areaShown(s.props.groups);
      return gs.length ? m(gs.length, gs.reduce((n, g) => n + g.places.join("").length, 0)) : NONE;
    }
    case "clients": {
      const xs = s.props.items.filter(clientsFilled);
      return xs.length ? m(xs.length, 0) : NONE;
    }
    // 業種向け(P7b): 施工事例 = 写真の枠(または帯)を持つので media(一覧表は表 = table)/ 年表 = 本文の字数・写真つきで写真のある項目があれば media。どちらも自分の色(強調色の帯)は持たない
    case "works": {
      const xs = s.props.items.filter((x) => worksFilled(x, s.variant));
      return xs.length ? m(xs.length, 0, s.variant === "table" ? { table: true } : { media: true }) : NONE;
    }
    case "timeline": {
      const xs = s.props.items.filter(timelineFilled);
      return xs.length ? m(xs.length, sum(xs.map((x) => x.body)), { media: s.variant === "photo" && xs.some((x) => x.image) }) : NONE;
    }
  }
}

/** 短い / 通常 / 長い(3.1)。長い = 項目 6 以上、または表の行が 8 以上。短い = 項目 3 以下・本文 160 字以下・写真も表も無い */
export function sizeOf(x: Pick<LpMetrics, "items" | "chars" | "media" | "table">): LpSize {
  if (x.items >= LONG_MIN_ITEMS || (x.table && x.items >= LONG_MIN_ROWS)) return "l";
  if (x.items <= SHORT_MAX_ITEMS && x.chars <= SHORT_MAX_CHARS && !x.media && !x.table) return "s";
  return "m";
}

/**
 * 自分の色を持つセクション(帯の割り当ての対象外。3.3 の 1): メインビジュアル・色の帯のキャンペーン / 予約ボタン / 数字(色の帯・写真の上)。
 * hero = 最初の画面。accent = 強調色の帯
 */
export function ownColor(s: LpSection): "hero" | "accent" | null {
  switch (s.type) {
    case "hero":
      return "hero";
    case "campaign":
      return s.variant === "banner" ? "accent" : null;
    case "cta":
      return s.variant === "band" ? "accent" : null;
    case "stats":
      return s.variant === "row" ? null : "accent";
    default:
      return null;
  }
}

// ---- 強調色の帯が 3 つ以上あるときの知らせ(段階 2C 後半 = P6b。design/style-review-p6a.md 4) ----

/** この数以上になったとき、知らせる(自動では何も変えない。保存・公開も止めない) */
export const ACCENT_BAND_NOTICE_MIN = 3;

/**
 * 強調色の帯になっているセクションの ID(上から)。数えるのは、公開ページに出る・非表示でないセクションのうち、自分の色(強調色)の帯を持つもの
 * (ownColor が accent。色が薄いときに反転の帯に替わる帯も、強調色の帯として数える)。写真・柄の帯(写真の上の数字)は数えない(視覚の重さが違うため)
 */
export function accentBandIds(sections: readonly LpSection[], data: LpData): string[] {
  return sections
    .filter((s) => !s.hidden && ownColor(s) === "accent" && sectionMetrics(s, data).rendered && !(s.type === "stats" && s.variant === "photo" && Boolean(s.props.image)))
    .map((s) => s.id);
}

/**
 * 操作の前後を比べて、3 つ目の強調色の帯を「いま付けた」セクションの ID を返す(付けていなければ null)。
 * 前は 3 つ未満で、後が 3 つ以上のときだけ。ページを開いたとき・初期の内容では呼ばない(操作の前後でだけ比べるので、出ない)
 */
export function newAccentBand(before: readonly LpSection[], after: readonly LpSection[], data: LpData): string | null {
  const was = accentBandIds(before, data);
  const now = accentBandIds(after, data);
  if (was.length >= ACCENT_BAND_NOTICE_MIN || now.length < ACCENT_BAND_NOTICE_MIN) return null;
  return now.find((id) => !was.includes(id)) ?? null;
}

// ---- 帯の割り当て(参考実装 assignBands と同じ入出力) ----

export type BandInput = { own?: string | null; size: LpSize };
export type BandResult = BandInput & { band: string; merge?: boolean };

/**
 * 帯の色を決める(3.3)。own 付き(メインビジュアル・色の帯)は自分の色 = 割り当ての対象外で、直前の色として覚える。
 * 普通のセクションは a(地の色)と b(面の色)を交互にする。最初の 1 つ・自分の色のセクションの直後は a。
 * 短いセクションが 2 つ続くときは、同じ色にして 1 つの帯にまとめる(2 つ目に merge = 上の余白を詰める)。
 * 参考実装との違い(1 か所): 参考実装は短いセクションが 3 つ以上続くと、全部を同じ色にまとめる(同じ色が 3 つ続く = 3.3 の 4 に反する)。
 * ここでは、まとめるのは 2 つまで(すでにまとめた 2 つ目の次の短いセクションは、反対の色から数え直す)。短いセクションが 2 つ以下しか続かない並びでは、参考実装と同じ出力
 */
export function assignBands<T extends BandInput>(secs: T[]): (T & { band: string; merge?: boolean })[] {
  let prev: string | null = null;
  let prevPlainSize: LpSize | null = null;
  let prevMerged = false;
  const out = secs as (T & { band: string; merge?: boolean })[];
  for (const s of out) {
    if (s.own) {
      s.band = s.own;
      prev = s.own;
      prevPlainSize = null;
      prevMerged = false;
      continue;
    }
    const alt = prev === "a" ? "b" : "a";
    if (prev && (prev === "a" || prev === "b") && s.size === "s" && prevPlainSize === "s" && !prevMerged) {
      s.band = prev;
      s.merge = true;
    } else s.band = alt;
    prevMerged = s.merge === true;
    prev = s.band;
    prevPlainSize = s.size;
  }
  return out;
}

// ---- ページ全体 ----

export type LpRhythm = {
  size: LpSize;
  /** 列数を決める項目の数(公開ページに出る数。空の項目を除く)。多くの種類は [項目の数]。料金・メニュー表は、カテゴリごとの行の数(カテゴリの並びのまま。出ないカテゴリは 0)。表示(view.tsx)と同じ数 */
  counts: readonly number[];
  /** 章の番号(1 から)。番号を振らないセクションは付かない(core/chapters.ts)。見せ方はスタイルが決める */
  chapter?: number;
  /** 普通のセクションの帯(a = 地の色 / b = 面の色)。自分の色のセクション・割り当てをしないページは、自分の色のセクションだけ undefined */
  band?: LpBandId;
  /** 短いセクションが続く 2 つ目(上の余白を詰める) */
  merge: boolean;
  /** メインビジュアルの直後の数字(上下を詰める) */
  compact: boolean;
};

/**
 * 列数を決める項目の数(公開ページに出る数)。表示(view.tsx)が、新方式のとき同じ値を使う。
 * 料金・メニュー表だけ、カテゴリごとの行の数(写真つきの案は、カテゴリごとに列数が決まる)。それ以外は sectionMetrics の項目の数
 */
export function sectionCounts(s: LpSection, mt: Pick<LpMetrics, "items">): number[] {
  if (s.type === "price") {
    const out = s.props.categories.map(() => 0);
    for (const c of shownPriceCategories(s.props.categories)) out[c.ci] = c.rows.length;
    return out;
  }
  // 対応エリア: [出るグループの数, グループごとの地名の数(グループの並びのまま。出ないグループは 0)]。一覧の列数は、グループごとの地名の数で決まる
  if (s.type === "area") {
    const out = s.props.groups.map(() => 0);
    for (const g of areaShown(s.props.groups)) out[g.i] = g.places.length;
    return [mt.items, ...out];
  }
  // 取引先: [出る項目の数, 種別の数(空でない種別。種別ごとの列数を決める)]
  if (s.type === "clients") return [mt.items, new Set(s.props.items.filter(clientsFilled).map((x) => x.kind.trim()).filter(Boolean)).size];
  // 年表: [出る項目の数, 文章の字数(題名 + 本文。「文章」の 2 段組を決める)]
  if (s.type === "timeline") return [mt.items, timelineChars(s.props.items.filter(timelineFilled))];
  return [mt.items];
}

/**
 * ページの上から、セクションごとの余白・帯を決める。結果は セクションの ID → 値。出ないセクション(非表示・何も出ない)は入らず、隣の判定にも入れない。
 * parallax = パララックス(帯を割り当てない。カードの面は別の CSS が決める)。普通のセクションが 3 つ以下のページも、割り当てない(全部 a)。
 * sizes = 短い・通常・長いの判定を、この値に固定するセクション(ID → 区分)。編集画面で文字を打っている間、字数が境目(160 字)をまたいでも、
 * 余白・帯が動かないようにする(打ち終わって欄を離れたとき、固定をやめて数え直す)。公開ページ・プレビューでは使わない。
 * counts = 列数を決める項目の数を、この値に固定するセクション(ID → counts)。項目の欄に最初の 1 字を打って、公開ページに出る項目の数が変わっても、列の数・位置が動かないようにする(sizes と同じ扱い)
 */
export function planRhythm(
  sections: readonly LpSection[],
  data: LpData,
  opts: { parallax?: boolean; sizes?: ReadonlyMap<string, LpSize>; counts?: ReadonlyMap<string, readonly number[]> } = {},
): Map<string, LpRhythm> {
  const rows = sections
    .filter((s) => !s.hidden)
    .map((s) => ({ s, mt: sectionMetrics(s, data) }))
    .filter((x) => x.mt.rendered)
    .map(({ s, mt }) => ({ id: s.id, s, own: ownColor(s), type: s.type, size: opts.sizes?.get(s.id) ?? sizeOf(mt), counts: opts.counts?.get(s.id) ?? sectionCounts(s, mt) }));
  const chapters = planChapters(rows.map((r) => r.s));
  const plain = rows.filter((r) => !r.own).length;
  const banded = !opts.parallax && plain >= BAND_MIN_PLAIN;
  const bands = banded ? assignBands(rows.map((r) => ({ own: r.own, size: r.size }))) : null;
  const out = new Map<string, LpRhythm>();
  rows.forEach((r, i) => {
    const b = bands?.[i];
    const band: LpBandId | undefined = r.own ? undefined : opts.parallax ? undefined : b ? (b.band as LpBandId) : "a";
    const chapter = chapters.get(r.id);
    out.set(r.id, {
      size: r.size,
      counts: r.counts,
      ...(chapter ? { chapter } : null),
      ...(band ? { band } : null),
      merge: b?.merge === true,
      // 数字のセクションが、メインビジュアルのすぐ次(出ているセクションの中で)にあるとき
      compact: r.type === "stats" && i > 0 && rows[i - 1].own === "hero",
    });
  });
  return out;
}
