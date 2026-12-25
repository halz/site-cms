// 見本(テンプレート)から作ったページの「サンプルのまま残っている文章」を数える。DB には触らない純関数。
// 作成時に、見本から複製した文章の指紋(ハッシュ)を doc.sample に保存する。見本のコードは後から直してよい
// (比べる相手は見本のコードではなく、作成時の指紋なので、作成済みのページの数え方は変わらない)。
//
// 「サンプルのまま」の数え方は 1 つだけ:
//   ① 保存してある指紋と同じ文章(1 文字でも書き換えたら外れる。空にしても外れる)。太字・リンクを使える欄は、太字・リンクの記号を除いた見える文字で比べる(付けただけでは外れない)
//   ② 文章の中に全角の「◯」が残っているもの(見本は、数字・店名・電話などを「◯」で伏せている)。見本から作ったページかどうかは見ない
//      例外: 前後の空白を除いて、ちょうど「◯」1 文字だけの文字は数えない(「あり」の印として使うため)
// 数えないもの: 見本に無い欄・項目で足した文章(見本の文章を写したものは、①で数える)、非表示のセクション(公開されないため)

import { SECTION_DEFS } from "@/lp/sections/defs";
import { obj, str } from "./kit";
import { isRichPath, richPlain } from "./rich";
import type { LpDoc } from "./doc";

/** 見本から作ったページが持つもの。template = 見本の ID / hashes = "<セクション ID>.<場所>" → 文章の指紋 */
export type LpSample = { template: string; hashes: Record<string, string> };

/** 数える印(全角の丸) */
export const SAMPLE_MARK = "◯";
/**
 * 指紋を取る文章の最短の長さ(作成時の取り方は templates/build.ts)。「お客様の声」「お支払い」のような短い見出し・ラベルは、
 * そのままでよい言葉なので数えない(いつまでも「サンプルのまま」と出て、同じ文字を打ち直しても消せなくなるため)。◯ を含むものは長さに関係なく数える
 */
export const SAMPLE_MIN_LENGTH = 10;
/** 保存する指紋の数の上限(これより多い分は捨てる) */
const MAX_HASHES = 2000;

/** 32 ビットの FNV-1a を 36 進にしたもの(暗号の強さは要らない。照合用の短い指紋) */
export function sampleHash(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(36);
}

export type StringLeaf = { path: string; value: string };

/** 内容(props)の中の文字をすべて拾う。場所は "items.1.title" の形(一覧は番号でたどる) */
export function stringLeaves(props: unknown, prefix = ""): StringLeaf[] {
  if (typeof props === "string") return prefix ? [{ path: prefix, value: props }] : [];
  if (Array.isArray(props)) return props.flatMap((v, i) => stringLeaves(v, prefix ? `${prefix}.${i}` : String(i)));
  if (props && typeof props === "object") return Object.entries(props).flatMap(([k, v]) => stringLeaves(v, prefix ? `${prefix}.${k}` : k));
  return [];
}

/** 一覧の番号を * にした場所(項目の並べ替え・追加・削除のあとでも、同じ欄として照合するため) */
const shapeOf = (path: string) => path.replace(/\.\d+(?=\.|$)/g, ".*");

const KEY_RE = /^[A-Za-z0-9_-]{1,40}\.[A-Za-z0-9_.*-]{1,120}$/;
const HASH_RE = /^[0-9a-z]{1,8}$/;

/** 保存値を読む。無い・壊れているときは undefined(「サンプルのまま」と数えない)。無くなったセクションの指紋は捨てる */
export function normalizeSample(v: unknown, sectionIds: ReadonlySet<string>): LpSample | undefined {
  if (v === undefined || v === null || typeof v !== "object" || Array.isArray(v)) return undefined;
  const o = obj(v);
  const template = str(o.template, 40).replace(/[^A-Za-z0-9_-]/g, "");
  if (!template || !o.hashes || typeof o.hashes !== "object" || Array.isArray(o.hashes)) return undefined;
  const hashes: Record<string, string> = {};
  for (const [key, h] of Object.entries(o.hashes as Record<string, unknown>)) {
    if (Object.keys(hashes).length >= MAX_HASHES) break;
    if (typeof h !== "string" || !HASH_RE.test(h) || !KEY_RE.test(key)) continue;
    if (!sectionIds.has(key.slice(0, key.indexOf(".")))) continue;
    hashes[key] = h;
  }
  return { template, hashes };
}

export type SampleItem = { sectionId: string; path: string; excerpt: string };
export type SampleLeft = { total: number; items: SampleItem[] };

/** 抜き出して見せる文章の長さ */
export const SAMPLE_EXCERPT = 20;
const excerptOf = (s: string) => {
  const flat = s.replace(/\s+/g, " ").trim();
  return flat.length > SAMPLE_EXCERPT ? `${flat.slice(0, SAMPLE_EXCERPT)}…` : flat;
};

/** サンプルのまま残っている文章(ページの上から順)。見本から作っていないページも、「◯」が残っていれば数える */
export function sampleLeft(doc: Pick<LpDoc, "sections" | "sample">): SampleLeft {
  // 欄(一覧の番号をそろえた場所)ごとの、作成時の指紋
  const known = new Map<string, Set<string>>();
  for (const [key, h] of Object.entries(doc.sample?.hashes ?? {})) {
    const dot = key.indexOf(".");
    const k = `${key.slice(0, dot)}.${shapeOf(key.slice(dot + 1))}`;
    (known.get(k) ?? known.set(k, new Set()).get(k)!).add(h);
  }
  const items: SampleItem[] = [];
  for (const s of doc.sections) {
    if (s.hidden) continue;
    const rich = SECTION_DEFS[s.type]?.rich;
    // 口コミを引用する「お客様の声」では、手で入れた声と注記は出ない(直す欄も無い)ので数えない
    const quoted = s.type === "voices" && s.props.source === "google";
    for (const { path, value } of stringLeaves(s.props)) {
      if (quoted && (path === "note" || path.startsWith("items."))) continue;
      // 太字・リンクを使える欄は、記号を外した見える文字で見る: 「**◯**」も「◯」だけ。見本の文章との照合も、見える文字で(太字・リンクを付けただけでは、サンプルのままでなくならない。
      // 文字を書き換えたら外れる)。指紋は、保存値そのもの(見本に記号がある場合)でも照合する。太字・リンクを使えない欄は、これまでどおり保存値で見る
      const isRich = Boolean(rich && isRichPath(rich, path));
      const shown = isRich ? richPlain(value) : value;
      const text = shown.trim();
      if (!text || text === SAMPLE_MARK) continue; // 空・「◯」だけ(「あり」の印)は数えない
      const hashes = known.get(`${s.id}.${shapeOf(path)}`);
      if (text.includes(SAMPLE_MARK) || hashes?.has(sampleHash(value)) || (isRich && hashes?.has(sampleHash(shown)))) items.push({ sectionId: s.id, path, excerpt: excerptOf(shown) });
    }
  }
  return { total: items.length, items };
}
