import { INDUSTRY_HEAD } from "@/lp/core/industry";
import { image, list, LP_LIST_MAX, pickItems, str, strc } from "@/lp/core/kit";
import { defineSection } from "@/lp/core/section-def";
import { ALT_MAX, resolveAlt } from "@/lp/core/seo-alt";

/** 入力の上限(デザイン仕様 2.1) */
export const WORKS_LIMITS = { ...INDUSTRY_HEAD, axis: 6, specLabel: 6, title: 24, tag: 10, spec: 20, no: 6 } as const;

/** 仕様の表の行の数(いつもこの数の欄を持ち、空の行は出さない)・絞り込みの軸の数 */
export const WORKS_SPEC_ROWS = 4;
export const WORKS_AXES = 2;
/** 絞り込みの軸ごとの札の数の上限(9 種類目以降の値を持つ事例は「すべて」のときだけ見える) */
export const WORKS_AXIS_MAX = 8;
/** 絞り込みの札を出す、事例の最小件数(これ未満は札を出さない) */
export const WORKS_FILTER_MIN_ITEMS = 5;
/** 「すべて」のとき最初に出す件数(案ごと)。これを超える件数があるとき「ほかの事例も見る」を出す */
export const WORKS_INITIAL = { grid: 6, table: 8, compare: 4 } as const;

/** tagA・tagB = 絞り込みの軸 1・2 の値 / spec = 仕様の表の値(specLabels の順) / image = 完成の写真(compare では AFTER)/ imageBefore = compare の BEFORE / no = 通し番号の固定(空なら並び順) */
export type WorksItem = { title: string; tagA: string; tagB: string; spec: string[]; image: string | null; imageAlt: string; imageBefore: string | null; imageBeforeAlt: string; no: string };
export type WorksProps = { eyebrow: string; heading: string; lead: string; axisLabels: string[]; specLabels: string[]; items: WorksItem[] };

export const newWorksItem = (): WorksItem => ({ title: "", tagA: "", tagB: "", spec: Array.from({ length: WORKS_SPEC_ROWS }, () => ""), image: null, imageAlt: "", imageBefore: null, imageBeforeAlt: "", no: "" });

/**
 * 公開ページに出る事例(題名か写真のどちらかがある事例。一覧表は写真を持たないので、題名が空の事例は出ない)。
 * 表示・余白の数え方・列数・絞り込みの札が、同じ判定を使う
 */
export const worksFilled = (x: Pick<WorksItem, "title" | "image">, variant: string): boolean => Boolean(x.title.trim() || (variant !== "table" && x.image));

/** 絞り込みの札: 軸ごとの値(前後の空白を除く。事例の中で最初に出た順に、軸ごと 8 種類まで。空の値は作らない) */
export type WorksAxes = { a: string[]; b: string[] };
export function worksAxes(items: readonly Pick<WorksItem, "tagA" | "tagB">[]): WorksAxes {
  const pick = (key: "tagA" | "tagB"): string[] => [...new Set(items.map((x) => x[key].trim()).filter(Boolean))].slice(0, WORKS_AXIS_MAX);
  return { a: pick("tagA"), b: pick("tagB") };
}
/** 値の番号(1〜8。軸に無い値・空は 0)。事例の data-a / data-b と、札の data-f が同じ番号を使う */
export const worksAxisNo = (axis: readonly string[], v: string): number => axis.indexOf(v.trim()) + 1;
/** 絞り込みの札を出すか(事例が 5 件以上で、値が合計 2 種類以上)。n = 公開ページに出る事例の数 */
export const worksFilterShown = (n: number, axes: WorksAxes): boolean => n >= WORKS_FILTER_MIN_ITEMS && axes.a.length + axes.b.length >= 2;

/** 施工事例: 事例を並べ、業種や種類で絞り込む(グリッド・一覧表・ビフォーアフター) */
export const works = defineSection<"works", WorksProps>({
  type: "works",
  label: "施工事例",
  description: "事例を並べ、業種や種類で絞り込む",
  variants: [
    { id: "grid", label: "グリッド" },
    { id: "table", label: "一覧表" },
    { id: "compare", label: "ビフォーアフター" },
  ],
  // 例の文字は「◯」で伏せてある(そのまま公開されても、本当の内容と誤解されないように)
  defaults: () => ({
    eyebrow: "WORKS",
    heading: "施工事例",
    lead: "お客様・エリア・内容・工期つきで、実際の事例をご紹介します。",
    axisLabels: ["業種", "種類"],
    specLabels: ["お客様", "エリア", "内容", "工期"],
    items: ["A", "B", "C"].map((c) => ({ title: `事例のタイトル ${c}`, tagA: `業種 ${c}`, tagB: `種類 ${c}`, spec: ["◯◯◯◯", "◯◯市", "内容を 1 行で書きます", "◯日"], image: null, imageAlt: "", imageBefore: null, imageBeforeAlt: "", no: "" })),
  }),
  normalize: (o, d) => ({
    eyebrow: str(o.eyebrow, WORKS_LIMITS.eyebrow, d.eyebrow),
    heading: str(o.heading, WORKS_LIMITS.heading, d.heading),
    lead: str(o.lead, WORKS_LIMITS.lead, d.lead),
    axisLabels: Array.from({ length: WORKS_AXES }, (_, i) => str(Array.isArray(o.axisLabels) ? o.axisLabels[i] : undefined, WORKS_LIMITS.axis, d.axisLabels[i])),
    specLabels: Array.from({ length: WORKS_SPEC_ROWS }, (_, i) => str(Array.isArray(o.specLabels) ? o.specLabels[i] : undefined, WORKS_LIMITS.specLabel, d.specLabels[i])),
    items: Array.isArray(o.items)
      ? list(o.items, LP_LIST_MAX.works, (x) => ({
          title: str(x.title, WORKS_LIMITS.title),
          tagA: str(x.tagA, WORKS_LIMITS.tag),
          tagB: str(x.tagB, WORKS_LIMITS.tag),
          spec: Array.from({ length: WORKS_SPEC_ROWS }, (_, i) => str(Array.isArray(x.spec) ? x.spec[i] : undefined, WORKS_LIMITS.spec)),
          image: image(x.image),
          imageAlt: strc(x.imageAlt, ALT_MAX),
          imageBefore: image(x.imageBefore),
          imageBeforeAlt: strc(x.imageBeforeAlt, ALT_MAX),
          no: str(x.no, WORKS_LIMITS.no),
        }))
      : d.items,
  }),
  needs: [],
  lists: [{ path: "items", label: "事例", max: LP_LIST_MAX.works, create: newWorksItem }],
  rich: ["lead"],
  // 写真の説明(alt): 自分の説明 → 事例の題名(完成・ビフォーとも)→ (写真が 1 枚だけのとき)見出し。グリッド・ビフォーアフターだけ(一覧表は写真なし)。
  // ビフォーアフターは、BEFORE があるとき BEFORE → AFTER の順で 2 枚とも出る(BEFORE が無い事例は AFTER だけ)
  photos: (p, variant) => {
    if (variant === "table") return [];
    const raw: { path: string; altPath: string; own: string; title: string; label: string }[] = [];
    p.items.forEach((it, i) => {
      if (!worksFilled(it, variant)) return;
      if (variant === "compare" && it.imageBefore) raw.push({ path: `items.${i}.imageBefore`, altPath: `items.${i}.imageBeforeAlt`, own: it.imageBeforeAlt, title: it.title, label: `事例 ${i + 1} の BEFORE` });
      if (it.image) raw.push({ path: `items.${i}.image`, altPath: `items.${i}.imageAlt`, own: it.imageAlt, title: it.title, label: `事例 ${i + 1}${variant === "compare" ? " の AFTER" : ""}` });
    });
    return raw.map((r) => ({ path: r.path, altPath: r.altPath, alt: resolveAlt(r.own, r.title, raw.length === 1 ? p.heading : ""), near: r.title, label: r.label }));
  },
  factPaths: ["items.*.spec.*"],
  headerLinkLabel: "施工事例",
  usesImage: (variant) => variant !== "table",
  addGroup: "industry",
  ai: {
    text: [
      { path: "heading", label: "見出し" },
      { path: "lead", label: "要約" },
    ],
    // お客様名・エリア・内容・工期・種類・番号・写真は事実なので、AI には書き直させない。事例の題名の言い回しだけを対象にする(件数も変えない)
    list: { key: "items", name: "事例", fields: [{ key: "title", label: "題名" }] },
    current: (p) => ({ heading: p.heading, lead: p.lead, items: pickItems(p.items, ["title"]) }),
    note: "仕様の表（お客様・エリア・内容・工期）・札・番号・写真は、AI は変えません（見出し・要約と、事例の題名の言い回しだけを書き直します）。",
  },
});
