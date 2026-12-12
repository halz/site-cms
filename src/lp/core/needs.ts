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
  /** 画面に出す項目の名前(例「質問 2」) */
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
      out.push({ kind: "empty", sectionId: section.id, sectionLabel: def.label, path, name: fieldName(section.type, path), excerpt: "" });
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
    return { kind: "sample", sectionId: i.sectionId, sectionLabel: SECTION_DEFS[s.type].label, path: i.path, name: fieldName(s.type, i.path), excerpt: i.excerpt };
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
