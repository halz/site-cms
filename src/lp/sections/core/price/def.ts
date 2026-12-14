import { bool, image, list, LP_LIST_MAX, pickItems, str, strc } from "@/lp/core/kit";
import { defineSection } from "@/lp/core/section-def";
import { ALT_MAX, resolveAlt } from "@/lp/core/seo-alt";

/** 税の表示。incl = 税込 / excl = 税別 / none = 書かない */
export const PRICE_TAX = ["incl", "excl", "none"] as const;
export type PriceTax = (typeof PRICE_TAX)[number];

/** 入力の上限(デザイン仕様 2.1)。画面の入力欄と、保存値の正規化の両方で使う */
export const PRICE_LIMITS = { eyebrow: 24, heading: 24, lead: 60, categoryName: 12, categoryNote: 40, name: 20, price: 12, unit: 6, duration: 8, desc: 60, tag: 4, footnote: 120 } as const;

/** from = 価格のあとに「〜」を付ける(「◯円から」) / unit = 単位(例: 1㎡) / photo = 「写真つき」のデザインだけで使う */
export type PriceRow = { name: string; price: string; from: boolean; unit: string; duration: string; desc: string; tag: string; photo: string | null; photoAlt: string };
export type PriceCategory = { name: string; note: string; rows: PriceRow[] };
export type PriceProps = { eyebrow: string; heading: string; lead: string; categories: PriceCategory[]; taxLabel: PriceTax; footnote: string };

/** カテゴリと、その中の表示する行(元の番号つき。編集画面の直接編集の行き先は元の番号で決まる) */
export type ShownPriceCategory = { cat: PriceCategory; ci: number; rows: { row: PriceRow; ri: number }[] };

/** 公開ページに出る行 = 品名が空でない行(価格が空でも出る。価格だけで品名が空の行は出ない) */
export const isPriceRowShown = (r: PriceRow): boolean => r.name.trim() !== "";

/**
 * 表示する行を選ぶ(表示と、余白・帯の判定の数え方が、必ず同じになるよう、この 1 つの関数を使う)。
 * 公開ページ: 品名の空の行・表示する行が無いカテゴリを除く。編集画面(editing): 全部(空の行も、番号を保ったまま)
 */
export function shownPriceCategories(cats: PriceCategory[], editing = false): ShownPriceCategory[] {
  return cats
    .map((cat, ci) => ({ cat, ci, rows: cat.rows.map((row, ri) => ({ row, ri })).filter((x) => editing || isPriceRowShown(x.row)) }))
    .filter((c) => editing || c.rows.length > 0);
}

/** 新しく足す行(空) */
export const newPriceRow = (): PriceRow => ({ name: "", price: "", from: false, unit: "", duration: "", desc: "", tag: "", photo: null, photoAlt: "" });
/**
 * 保存済みのページの正規化で、値が欠けていたとき(壊れた値・古い値)に使う文章。新しく足すセクションの既定の文章(defaults)を直しても、
 * 保存済みのページの表示は変わらないように、これまでの既定のまま固定する(P6b。新しいセクションの既定の文章だけを変える)
 */
const FALLBACK_FOOTNOTE = "キャンセル料・追加料金などの条件があれば、ここに書きます。";
const FALLBACK_CATEGORIES = (): PriceCategory[] => [
  {
    name: "基本メニュー",
    note: "",
    rows: [
      { ...newPriceRow(), name: "メニュー名 A", price: "¥◯,◯◯◯", duration: "約◯分", desc: "含まれる内容や条件を 1 行で書きます。" },
      { ...newPriceRow(), name: "メニュー名 B", price: "¥◯,◯◯◯", from: true, duration: "約◯分", desc: "「〜」を付けると「◯円から」の表示になります。" },
      { ...newPriceRow(), name: "メニュー名 C", price: "¥◯,◯◯◯", desc: "数字と条件を入れると、選びやすくなります。" },
    ],
  },
];
const row = (name: string, extra: Partial<PriceRow> = {}): PriceRow => ({ ...newPriceRow(), name, price: "¥◯,◯◯◯", ...extra });

/** 料金・メニュー表: カテゴリごとに、品名・価格・所要時間・説明を並べる */
export const price = defineSection<"price", PriceProps>({
  type: "price",
  label: "料金・メニュー表",
  description: "カテゴリごとに、品名と価格を並べる",
  variants: [
    { id: "list", label: "一覧" },
    { id: "columns", label: "2 段組" },
    { id: "photo", label: "写真つき" },
  ],
  // 例の数字は「◯」で伏せてある(そのまま公開されても、本当の料金と誤解されないように)。説明・注記は、お店の人への指示文ではなく、書いたあとの文章の見本(◯ が残っていれば「サンプルのまま」と数える)
  defaults: () => ({
    eyebrow: "PRICE",
    heading: "料金・メニュー",
    lead: "料金は◯◯円から。内容によって変わる場合は、事前にお伝えします。",
    categories: [
      {
        name: "基本メニュー",
        note: "",
        rows: [
          row("メニュー名 A", { duration: "約◯分", desc: "◯◯・◯◯込みの基本のメニューです。" }),
          row("メニュー名 B", { from: true, duration: "約◯分", desc: "◯◯◯の内容によって、料金が変わります。" }),
          row("メニュー名 C", { desc: "◯◯◯・◯◯◯をセットにしたメニューです。" }),
        ],
      },
    ],
    taxLabel: "none",
    footnote: "キャンセルは◯日前までにご連絡ください。追加料金は◯◯◯◯円からです。",
  }),
  normalize: (o, d) => ({
    eyebrow: str(o.eyebrow, PRICE_LIMITS.eyebrow, d.eyebrow),
    heading: str(o.heading, PRICE_LIMITS.heading, d.heading),
    lead: str(o.lead, PRICE_LIMITS.lead, d.lead),
    categories: Array.isArray(o.categories)
      ? list(o.categories, LP_LIST_MAX.priceCategories, (c) => ({
          name: str(c.name, PRICE_LIMITS.categoryName),
          note: str(c.note, PRICE_LIMITS.categoryNote),
          rows: list(c.rows, LP_LIST_MAX.priceRows, (r) => ({
            name: str(r.name, PRICE_LIMITS.name),
            price: str(r.price, PRICE_LIMITS.price),
            from: bool(r.from, false),
            unit: str(r.unit, PRICE_LIMITS.unit),
            duration: str(r.duration, PRICE_LIMITS.duration),
            desc: str(r.desc, PRICE_LIMITS.desc),
            tag: str(r.tag, PRICE_LIMITS.tag),
            photo: image(r.photo),
            photoAlt: strc(r.photoAlt, ALT_MAX),
          })),
        }))
      : FALLBACK_CATEGORIES(),
    taxLabel: (PRICE_TAX as readonly unknown[]).includes(o.taxLabel) ? (o.taxLabel as PriceTax) : d.taxLabel,
    footnote: str(o.footnote, PRICE_LIMITS.footnote, FALLBACK_FOOTNOTE),
  }),
  needs: [],
  lists: [
    { path: "categories", label: "カテゴリ", max: LP_LIST_MAX.priceCategories, create: () => ({ name: "", note: "", rows: [newPriceRow()] }) },
    { path: "categories.*.rows", label: "料金の行", max: LP_LIST_MAX.priceRows, create: newPriceRow },
  ],
  rich: ["lead"],
  // 写真の説明(alt): 自分の説明 → 品名 → (写真が 1 枚だけのとき)見出し。写真つきだけ。品名が空の行は公開ページに出ない
  photos: (p, variant) => {
    if (variant !== "photo") return [];
    const xs = shownPriceCategories(p.categories).flatMap((c) => c.rows.filter((r) => r.row.photo).map((r) => ({ row: r.row, path: `categories.${c.ci}.rows.${r.ri}` })));
    return xs.map((x, n) => ({ path: `${x.path}.photo`, altPath: `${x.path}.photoAlt`, alt: resolveAlt(x.row.photoAlt, x.row.name, xs.length === 1 ? p.heading : ""), near: x.row.name, label: `${n + 1} 枚目` }));
  },
  recommended: ["categories.*.rows.*.name", "categories.*.rows.*.price"],
  factPaths: ["categories.*.rows.*.price", "categories.*.rows.*.duration", "categories.*.rows.*.unit"],
  moneyPaths: ["categories.*.rows.*.price"],
  headerLinkLabel: "料金",
  usesImage: (variant) => variant === "photo",
  ai: {
    text: [
      { path: "heading", label: "見出し" },
      { path: "lead", label: "要約" },
      { path: "footnote", label: "注記" },
    ],
    // 価格・単位・所要時間・札・写真は事実なので、AI には書き直させない(カテゴリ名・補足・品名・説明だけ)
    parts: (p) =>
      p.categories.flatMap((c, ci) => [
        { path: `categories.${ci}.name`, label: `カテゴリ ${ci + 1} の名前` },
        { path: `categories.${ci}.note`, label: `カテゴリ ${ci + 1} の補足` },
        ...c.rows.flatMap((_, ri) => [
          { path: `categories.${ci}.rows.${ri}.name`, label: `カテゴリ ${ci + 1} の ${ri + 1} 行目の品名` },
          { path: `categories.${ci}.rows.${ri}.desc`, label: `カテゴリ ${ci + 1} の ${ri + 1} 行目の説明` },
        ]),
      ]),
    current: (p) => ({
      heading: p.heading,
      lead: p.lead,
      footnote: p.footnote,
      categories: p.categories.map((c) => ({ name: c.name, note: c.note, rows: pickItems(c.rows, ["name", "desc"]) })),
    }),
    note: "価格・所要時間・札・写真は、AI は変えません。",
  },
});
