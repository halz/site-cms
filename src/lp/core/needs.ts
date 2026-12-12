// 「未入力」と「見本の文」の一覧(P11a)。DB・画面には触らない純関数。
//   未入力   = 各セクションの def.recommended(入れてほしい文章の場所)が空のまま。一覧の項目は、ほかに何か入っている項目だけ数える(まるごと空の項目は数えない)。非表示のセクションは数えない
//   見本の文 = core/sample.ts の sampleLeft(見本のままの文章。「◯」が残る文章も含む)
// 編集画面の「未入力・見本の文」の一覧・上の札・公開前の確認・かんたん開設の手順 3 が、この 1 つの結果を使う。

import { SECTION_DEFS } from "@/lp/sections/defs";
import { isRichPath, richPlain } from "./rich";
import { sampleLeft, stringLeaves, SAMPLE_MARK } from "./sample";
import type { LpDoc, LpSection } from "./doc";

export type FixKind = "empty" | "sample";
export type FixItem = {
  kind: FixKind;
  sectionId: string;
  sectionLabel: string;
  /** 文章の場所(props の中。例 "items.0.q") */
  path: string;
  /** 画面に出す項目の名前(例「質問 2」「カット › 価格」。1 つのセクションの中で重ならない) */
  name: string;
  /** 見本の文のとき、文章の抜き出し(未入力は "") */
  excerpt: string;
};
export type FixList = { empty: FixItem[]; sample: FixItem[]; /** ページの上から順(同じ場所なら未入力が先) */ all: FixItem[]; /** 見本の文のうち、数字(半角・全角)か「◯」を含むものがある */ sampleHasFigure: boolean };

/** 項目の中身を見るとき、「何か入っている」と数えない文字(選択肢の値。新しい項目にも最初から入っている) */
const IGNORED_KEYS = new Set(["kind", "variant"]);

/** 場所の名前。種類ごとの名前が決まっていればそれ、なければ最後の語から決める */
const FIELD_NAMES: Record<string, string> = {
  "hero:title": "キャッチコピー",
  "price:categories.*.rows.*.name": "品名",
  "price:categories.*.rows.*.price": "価格",
  "people:items.*.name": "名前",
  "faq:items.*.q": "質問",
  "faq:items.*.a": "答え",
};
const KEY_NAMES: Record<string, string> = {
  eyebrow: "小見出し",
  heading: "見出し",
  title: "見出し",
  lead: "説明文",
  body: "本文",
  note: "補足",
  caption: "説明",
  desc: "説明",
  name: "名前",
  label: "ボタンの文字",
  q: "質問",
  a: "答え",
  text: "文章",
  bio: "紹介文",
  role: "肩書",
  price: "価格",
  footnote: "注記",
  duration: "所要時間",
  unit: "単位",
  value: "数字",
  year: "年",
};

const shapeOf = (path: string) => path.replace(/\.\d+(?=\.|$)/g, ".*");

/** 項目の名前: 「質問 2」のように、一覧の中の項目は番号を付ける(いちばん内側の一覧の番号) */
export function fieldName(type: string, path: string): string {
  const shape = shapeOf(path);
  const base = FIELD_NAMES[`${type}:${shape}`] ?? KEY_NAMES[shape.split(".").pop() ?? ""] ?? "文章";
  const idx = path.split(".").filter((x) => /^\d+$/.test(x));
  const innermost = idx.length ? Number(idx[idx.length - 1]) + 1 : null;
  return innermost === null ? base : `${base} ${innermost}`;
}

// ---- 一覧の中の項目の名前(親の名前つき) ----
// 「価格 1」「文章 2」だけでは、どのメニュー・どの人の値か分からない。一覧の中の項目には、その 1 件の名前(見出しにあたる欄の値)を前に付ける。
//   例: 「カット › 価格」「スタッフ 1 › 紹介文」。1 つのセクションの中で、同じ名前の欄が 2 つ出ないようにする(fieldNames が保証する)

/** 一覧の 1 件の「呼び名」(名前の欄が空のとき「メニュー 2」のように番号と組みにする)。決まっていない一覧は、いちばん内側の語から決める */
const ITEM_KINDS: Record<string, string> = {
  "price:categories.*": "カテゴリ",
  "price:categories.*.rows.*": "メニュー",
  "people:items.*": "スタッフ",
  "people:items.*.links.*": "リンク",
  "flow:steps.*": "ステップ",
  "faq:items.*": "質問",
  "notes:items.*": "注意書き",
  "contact:methods.*": "連絡方法",
  "stats:items.*": "数字",
  "reasons:items.*": "理由",
  "voices:items.*": "お客様の声",
  "news:items.*": "お知らせ",
  "works:items.*": "実績",
  "service:items.*": "サービス",
  "clients:items.*": "取引先",
  "area:groups.*": "エリア",
  "timeline:items.*": "できごと",
  "info:rows.*": "項目",
  "gallery:images.*": "写真",
};
const LIST_KEY_KINDS: Record<string, string> = { items: "項目", rows: "行", steps: "ステップ", categories: "カテゴリ", groups: "グループ", methods: "連絡方法", links: "リンク" };
/** 1 件の「名前」にあたる欄(この順で、その 1 件にある最初のもの) */
const TITLE_KEYS = ["name", "title", "q", "label", "heading"];

/** 項目の中の欄の呼び名(fieldName の KEY_NAMES で足りない欄。「文章」としか出ないものに、分かる名前を付ける) */
const LEAF_NAMES: Record<string, string> = {
  photoAlt: "写真の説明",
  imageAlt: "写真の説明",
  imageBeforeAlt: "ビフォー写真の説明",
  alt: "写真の説明",
  src: "写真",
  tag: "タグ",
  tagA: "タグ A",
  tagB: "タグ B",
  url: "リンク先",
  kind: "種類",
  ref: "リンク先",
  date: "日付",
  attribute: "属性",
  no: "番号",
  places: "地名",
  period: "期間",
};
/** 文字の一覧(["経験 5 年", …])の呼び名。後ろに、その一覧の中の番号を付ける */
const ARRAY_NAMES: Record<string, string> = {
  "people:items.*.facts.*": "ひとこと",
  "works:items.*.spec.*": "仕様",
  "works:axisLabels.*": "軸の名前",
  "works:specLabels.*": "仕様の名前",
  "service:items.*.tags.*": "タグ",
};
/** 種類ごとの、欄の呼び名(上の表より先に見る) */
const SHAPE_LEAF_NAMES: Record<string, string> = { "voices:items.*.text": "感想" };

const isIndex = (seg: string) => /^\d+$/.test(seg);
const clipTitle = (s: string) => {
  const flat = s.replace(/\s+/g, " ").trim();
  const chars = Array.from(flat);
  return chars.length > 16 ? `${chars.slice(0, 16).join("")}…` : flat;
};

/**
 * セクションの文字の欄すべての名前(場所 → 名前)。1 つのセクションの中で、同じ名前が 2 つ出ない。
 *   一覧の外の欄          : 「見出し」「本文」など(fieldName と同じ)
 *   一覧の 1 件の名前の欄 : 「質問 2」「メニュー 3」(呼び名 + その一覧の中の通し番号。入れ子でも番号は重ならない)
 *   一覧の中のほかの欄    : 「<その 1 件の名前> › 価格」。その 1 件の名前が空なら「<呼び名> <通し番号> › 価格」。同じ名前の 1 件が 2 つ以上あるときだけ、「カット 1 › 価格」のように番号を足す
 *   文字の一覧の中の 1 つ : 「<その 1 件の名前> › ひとこと 2」(その一覧の中の番号)
 */
export function fieldNames(section: Pick<LpSection, "type" | "props">): Map<string, string> {
  const cached = NAMES_CACHE.get(section.props as object);
  if (cached && cached.type === section.type) return cached.names;
  const names = computeNames(section);
  if (section.props && typeof section.props === "object") NAMES_CACHE.set(section.props as object, { type: section.type, names });
  return names;
}
const NAMES_CACHE = new WeakMap<object, { type: string; names: Map<string, string> }>();

/** 1 つの欄の名前(同じセクションの中で重ならない) */
export const fieldNameIn = (section: Pick<LpSection, "type" | "props">, path: string): string => fieldNames(section).get(path) ?? fieldName(section.type, path);

function computeNames(section: Pick<LpSection, "type" | "props">): Map<string, string> {
  const { type } = section;
  const leaves = stringLeaves(section.props);
  const rich = SECTION_DEFS[type]?.rich;
  const plain = (path: string, value: string) => (rich && isRichPath(rich, path) ? richPlain(value) : value);
  const valueOf = new Map(leaves.map((l) => [l.path, l.value]));
  type Item = { prefix: string; shape: string; ordinal: number; kind: string; titleKey: string | null; label: string };
  const items = new Map<string, Item>();
  const counts = new Map<string, number>();
  const itemPrefixOf = (segs: string[]): string | null => {
    for (let j = segs.length - 2; j >= 0; j--) if (isIndex(segs[j])) return segs.slice(0, j + 1).join(".");
    return null;
  };
  // 1 件ずつ、通し番号・呼び名・名前の欄を決める(文字の欄が出てくる順 = ページの上から)
  for (const l of leaves) {
    const prefix = itemPrefixOf(l.path.split("."));
    if (prefix === null || items.has(prefix)) continue;
    const shape = shapeOf(prefix);
    const ordinal = (counts.get(shape) ?? 0) + 1;
    counts.set(shape, ordinal);
    const lastKey = shape.split(".").filter((x) => x !== "*").pop() ?? "";
    const kind = ITEM_KINDS[`${type}:${shape}`] ?? LIST_KEY_KINDS[lastKey] ?? "項目";
    const titleKey = TITLE_KEYS.find((k) => valueOf.has(`${prefix}.${k}`)) ?? null;
    items.set(prefix, { prefix, shape, ordinal, kind, titleKey, label: "" });
  }
  // 1 件の名前: 名前の欄の値(16 文字まで)。空なら「呼び名 通し番号」。同じ名前が 2 件以上なら、そのうちの順に番号を足す
  const byTitle = new Map<string, Item[]>();
  for (const it of items.values()) {
    const t = it.titleKey ? clipTitle(plain(`${it.prefix}.${it.titleKey}`, valueOf.get(`${it.prefix}.${it.titleKey}`) ?? "")) : "";
    it.label = t || `${it.kind} ${it.ordinal}`;
    if (t) (byTitle.get(`${it.shape}\0${t}`) ?? byTitle.set(`${it.shape}\0${t}`, []).get(`${it.shape}\0${t}`)!).push(it);
  }
  for (const group of byTitle.values()) if (group.length > 1) group.forEach((it, k) => (it.label = `${it.label} ${k + 1}`));

  const names = new Map<string, string>();
  for (const l of leaves) {
    const segs = l.path.split(".");
    const shape = shapeOf(l.path);
    const last = segs[segs.length - 1];
    const prefix = itemPrefixOf(segs);
    const item = prefix === null ? null : items.get(prefix)!;
    let name: string;
    if (isIndex(last)) {
      // 文字の一覧の中の 1 つ
      const arrayName = ARRAY_NAMES[`${type}:${shape}`] ?? "項目";
      name = `${item ? `${item.label} › ` : ""}${arrayName} ${Number(last) + 1}`;
    } else if (item && item.titleKey && l.path === `${item.prefix}.${item.titleKey}`) {
      name = `${item.kind} ${item.ordinal}`;
    } else {
      const base = SHAPE_LEAF_NAMES[`${type}:${shape}`] ?? FIELD_NAMES[`${type}:${shape}`] ?? LEAF_NAMES[last] ?? KEY_NAMES[last] ?? "文章";
      name = item ? `${item.label} › ${base}` : base;
    }
    names.set(l.path, name);
  }
  // 最後の保証: それでも同じ名前が重なったら、重なった欄だけに、ページの上からの番号を足す
  const seen = new Map<string, string[]>();
  for (const [path, name] of names) (seen.get(name) ?? seen.set(name, []).get(name)!).push(path);
  const used = new Set(names.values());
  for (const [name, paths] of seen) {
    if (paths.length < 2) continue;
    paths.forEach((path, k) => {
      let n = k + 1;
      let next = `${name} ${n}`;
      while (used.has(next)) next = `${name} ${++n}`;
      used.add(next);
      names.set(path, next);
    });
  }
  return names;
}

/** 場所の書き方(* 入り)に合う、実際の場所をすべて(値が文字のものだけ)。空の文字も含める */
function expand(props: unknown, pattern: string): string[] {
  const walk = (node: unknown, segs: string[], prefix: string): string[] => {
    if (segs.length === 0) return typeof node === "string" ? [prefix] : [];
    const [head, ...rest] = segs;
    if (head === "*") return Array.isArray(node) ? node.flatMap((v, i) => walk(v, rest, prefix ? `${prefix}.${i}` : String(i))) : [];
    if (node && typeof node === "object" && !Array.isArray(node)) return walk((node as Record<string, unknown>)[head], rest, prefix ? `${prefix}.${head}` : head);
    return [];
  };
  return walk(props, pattern.split("."), "");
}

/** 項目(場所の中のいちばん内側の一覧の 1 件)の前置き。一覧の中でなければ null */
function itemPrefix(path: string): string | null {
  const segs = path.split(".");
  let last = -1;
  segs.forEach((s, i) => {
    if (/^\d+$/.test(s)) last = i;
  });
  return last < 0 ? null : segs.slice(0, last + 1).join(".");
}

const textOf = (section: LpSection, path: string, value: string): string => {
  const rich = SECTION_DEFS[section.type]?.rich;
  return (rich && isRichPath(rich, path) ? richPlain(value) : value).trim();
};

/** 「未入力」: 入れてほしい場所が空(空白だけも空)で、その項目に何か入っているもの */
function emptyOf(section: LpSection): FixItem[] {
  if (section.hidden) return [];
  const def = SECTION_DEFS[section.type];
  const recommended = def?.recommended;
  if (!recommended?.length) return [];
  const leaves = stringLeaves(section.props);
  const out: FixItem[] = [];
  for (const pattern of recommended) {
    for (const path of expand(section.props, pattern)) {
      const value = leaves.find((l) => l.path === path)?.value;
      if ((value === undefined ? "" : textOf(section, path, value)) !== "") continue;
      const prefix = itemPrefix(path);
      if (prefix) {
        // 一覧の項目は、ほかに何か入っているときだけ(まるごと空の項目は、足したばかりの空の行なので数えない)
        const filled = leaves.some((l) => l.path !== path && l.path.startsWith(`${prefix}.`) && !IGNORED_KEYS.has(l.path.split(".").pop() ?? "") && textOf(section, l.path, l.value) !== "");
        if (!filled) continue;
      }
      out.push({ kind: "empty", sectionId: section.id, sectionLabel: def.label, path, name: fieldNameIn(section, path), excerpt: "" });
    }
  }
  // 画面の上から順(内容の中での並び)
  const at = (p: string) => leaves.findIndex((l) => l.path === p);
  return out.sort((a, b) => at(a.path) - at(b.path));
}

/** 「未入力」と「見本の文」の一覧 */
export function needsFix(doc: Pick<LpDoc, "sections" | "sample">): FixList {
  const empty = doc.sections.flatMap(emptyOf);
  const left = sampleLeft(doc);
  const byId = new Map(doc.sections.map((s) => [s.id, s]));
  const sample: FixItem[] = left.items.map((i) => {
    const s = byId.get(i.sectionId)!;
    return { kind: "sample", sectionId: i.sectionId, sectionLabel: SECTION_DEFS[s.type].label, path: i.path, name: fieldNameIn(s, i.path), excerpt: i.excerpt };
  });
  const order = new Map(doc.sections.map((s, i) => [s.id, i]));
  const all = [...empty, ...sample].sort((a, b) => (order.get(a.sectionId)! - order.get(b.sectionId)!) || (a.kind === b.kind ? 0 : a.kind === "empty" ? -1 : 1));
  // 見本の文のうち、数字(半角・全角)か「◯」を含むもの(excerpt は 20 字までなので、元の文章で見る)
  const sampleHasFigure = left.items.some((i) => {
    const s = byId.get(i.sectionId)!;
    const v = textOf(s, i.path, stringLeaves(s.props).find((l) => l.path === i.path)?.value ?? "");
    return /[0-9０-９]/.test(v) || v.includes(SAMPLE_MARK);
  });
  return { empty, sample, all, sampleHasFigure };
}

/** 一覧・確認の 1 行。key = "<セクション ID>\0<場所>"(サーバーの画面からも使うので、ここ(純粋なコード)に置く) */
export type FixRow = { key: string; kind: FixKind; sectionLabel: string; name: string; excerpt: string };
export const FIX_KIND_LABELS: Record<FixKind, string> = { empty: "未入力", sample: "見本の文" };
export const fixKey = (i: { sectionId: string; path: string }) => `${i.sectionId}\0${i.path}`;
export const fixRows = (items: readonly FixItem[]): FixRow[] => items.map((i) => ({ key: fixKey(i), kind: i.kind, sectionLabel: i.sectionLabel, name: i.name, excerpt: i.excerpt }));
