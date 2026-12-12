import { image, list, LP_LIST_MAX, safeUrl, str, strc } from "@/lp/core/kit";
import { defineSection } from "@/lp/core/section-def";
import { ALT_MAX, type PhotoSpot, resolveAlt } from "@/lp/core/seo-alt";

/** 入力の上限(デザイン仕様 2.6)。body の推奨: 一覧は 80 字・カードと「最新を大きく」は 100 字 */
export const NEWS_LIMITS = { eyebrow: 24, heading: 24, lead: 60, title: 30, body: 100, tag: 6 } as const;

/** 表示する件数(新しい順)。既定 3・最大 5 */
export const NEWS_SHOW = { min: 1, max: 5, default: 3 } as const;
/** この日数より古いお知らせは自動で隠す(0 = 隠さない)。選べる日数と既定 */
export const NEWS_STALE_CHOICES = [0, 30, 60, 90, 180, 365] as const;
export const NEWS_STALE_DEFAULT = 180;
export const NEWS_STALE_MAX = 3650;

/** date = YYYY-MM-DD(空 = 日付なし。古さを判定せず出す)/ url = 詳しいページ(任意。http(s) か サイト内)/ image = 「最新を大きく」で使う写真 */
export type NewsItem = { date: string; title: string; body: string; tag: string; url: string; image: string | null; imageAlt: string };
export type NewsProps = { eyebrow: string; heading: string; lead: string; limit: number; staleDays: number; items: NewsItem[] };

export const newNewsItem = (): NewsItem => ({ date: "", title: "", body: "", tag: "", url: "", image: null, imageAlt: "" });

/** 実在する YYYY-MM-DD だけ(2026-02-30 のような日は空にする) */
export function newsDate(v: unknown): string {
  const s = typeof v === "string" ? v.trim() : "";
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return "";
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3] ? s : "";
}

const int = (v: unknown, min: number, max: number, fallback: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : fallback);

/** お知らせ: 日付・見出し・本文。新しい順に最大 limit 件だけ出し、古くなったら自動で隠す */
export const news = defineSection<"news", NewsProps>({
  type: "news",
  label: "お知らせ",
  description: "営業日・新メニュー・休業などを、新しい順に数件だけ出す（古いものは自動で隠れる）",
  variants: [
    { id: "list", label: "一覧" },
    { id: "cards", label: "カード" },
    { id: "latest", label: "最新を大きく" },
  ],
  // 例の日付は入れない(日付が空のお知らせは、古くなっても隠れない)。題・本文は、お店の人への指示文ではなく、書いたあとの文章の見本にする(◯ が残っていれば「サンプルのまま」と数える)
  defaults: () => ({
    eyebrow: "NEWS",
    heading: "お知らせ",
    lead: "",
    limit: NEWS_SHOW.default,
    staleDays: NEWS_STALE_DEFAULT,
    items: [
      { date: "", title: "年末年始の営業について（◯月◯日〜◯日はお休みです）", body: "◯月◯日〜◯日は休業いたします。◯日から通常どおり営業します。", tag: "営業", url: "", image: null, imageAlt: "" },
      { date: "", title: "新メニュー「◯◯◯◯」のご案内", body: "", tag: "新着", url: "", image: null, imageAlt: "" },
    ],
  }),
  normalize: (o, d) => ({
    eyebrow: str(o.eyebrow, NEWS_LIMITS.eyebrow, d.eyebrow),
    heading: str(o.heading, NEWS_LIMITS.heading, d.heading),
    lead: str(o.lead, NEWS_LIMITS.lead, d.lead),
    limit: int(o.limit, NEWS_SHOW.min, NEWS_SHOW.max, d.limit),
    staleDays: int(o.staleDays, 0, NEWS_STALE_MAX, d.staleDays),
    items: Array.isArray(o.items)
      ? list(o.items, LP_LIST_MAX.news, (x) => ({
          date: newsDate(x.date),
          title: str(x.title, NEWS_LIMITS.title),
          body: str(x.body, NEWS_LIMITS.body),
          tag: str(x.tag, NEWS_LIMITS.tag),
          url: safeUrl(x.url),
          image: image(x.image),
          imageAlt: strc(x.imageAlt, ALT_MAX),
        }))
      : [
          { date: "", title: "お知らせのタイトル（例: 年末年始の営業について）", body: "お知らせの内容を、短く書きます。", tag: "営業", url: "", image: null, imageAlt: "" },
          { date: "", title: "お知らせのタイトル（例: 新メニューのご案内）", body: "", tag: "新着", url: "", image: null, imageAlt: "" },
        ], // 保存済みのページで items が欠けていたときは、これまでの既定のまま(新しい既定の文章を直しても、保存済みの表示は変えない)
  }),
  needs: [],
  lists: [
    { path: "items", label: "お知らせ", max: LP_LIST_MAX.news, create: newNewsItem },
  ],
  rich: ["lead", "items.*.body"],
  photos: (p, variant) => newsPhotos(p, variant),
  factPaths: ["items.*.date"],
  headerLinkLabel: "お知らせ",
  usesImage: (variant) => variant === "latest",
  ai: {
    text: [
      { path: "heading", label: "見出し" },
      { path: "lead", label: "要約" },
    ],
    // お知らせの日付・見出し・本文・札・リンクは事実(営業日・休業など)なので、AI には見せず、書き直させない。見出しと要約だけを対象にする
    current: (p) => ({ heading: p.heading, lead: p.lead }),
    note: "お知らせの日付・見出し・本文・リンクは、AI は変えません（セクションの見出しと要約だけを書き直します）。",
  },
});

/**
 * 表示される写真(「最新を大きく」の先頭 1 件だけ)。説明(alt)の順: 自分の説明 → お知らせの見出し → セクションの見出し。
 * today = 今日の日付(表示側が渡す。古いお知らせを隠した上での先頭を決める。検索のチェックは渡さなくてよい = 日付で隠さない)
 */
export function newsPhotos(p: NewsProps, variant: string, today?: string): PhotoSpot[] {
  if (variant !== "latest") return [];
  const first = visibleNews(p, today)[0];
  if (!first?.item.image) return [];
  return [{ path: `items.${first.i}.image`, altPath: `items.${first.i}.imageAlt`, alt: resolveAlt(first.item.imageAlt, first.item.title, p.heading), near: first.item.title, label: "お知らせの写真" }];
}

// ---- いま公開ページに出すお知らせ(純関数。今日の日付は呼ぶ側が渡す) ----

/** from から to までの日数(YYYY-MM-DD どうし。to が後なら正) */
export function daysBetween(from: string, to: string): number {
  const t = (s: string) => Date.parse(`${s}T00:00:00Z`);
  return Math.round((t(to) - t(from)) / 86400000);
}

/**
 * 公開ページに出すお知らせ: 見出しのあるもののうち、staleDays より古いものを除き、新しい順に limit 件(cap があれば、それ以下)だけ。
 * 日付が空のお知らせは、古さを判定せず出し、件数に数える(日付のあるものの後ろに、入力の順で並べる)。日付が今日より先のものは、そのまま出す
 */
export function visibleNews(p: Pick<NewsProps, "items" | "limit" | "staleDays">, today: string | undefined, cap: number = NEWS_SHOW.max): { item: NewsItem; i: number }[] {
  const alive = p.items
    .map((item, i) => ({ item, i }))
    .filter(({ item }) => item.title.trim() && !(item.date && today && p.staleDays > 0 && daysBetween(item.date, today) > p.staleDays));
  const dated = alive.filter((x) => x.item.date).sort((a, b) => (a.item.date === b.item.date ? a.i - b.i : a.item.date < b.item.date ? 1 : -1));
  const undated = alive.filter((x) => !x.item.date);
  return [...dated, ...undated].slice(0, Math.min(p.limit, cap));
}
