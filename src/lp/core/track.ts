// 写真の保存待ちのあいだの「入れ先」の追いかけ(画面の上での直接編集)。DOM・通信に触らない純粋な関数。
//
// 写真を選んでから保存が終わるまでに、項目の追加・削除・並べ替え、親(料金表のカテゴリなど)の動き、セクションの削除・元に戻すなどが入ることがある。
// 以前は、保存が終わったあとの内容から「同じ中身の項目」を探していたが、中身の照合では、消した項目と同じ位置に足した別の項目などを区別できない。
// そこで、中身は見ずに、「保存待ちのあいだに起きた変更」(操作の種類と場所)を順に当てはめて、入れ先の場所を書き換える。
//   - 項目の追加・削除・移動: 番号をずらす。対象そのもの(か、その親)が消えたら「入れない」(null)。
//   - セクションの移動・追加・複製: セクションは ID で追うので、入れ先はそのまま。セクションの削除は「入れない」。
//   - 文字や写真の書き換えなど、並びを変えない操作: そのまま。
//   - 確実に書き換えられない変更(元に戻す・やり直す、AI の反映、並びをまとめて置き換える操作、履歴の復元など): そのセクション(または全体)の入れ先は「入れない」。
// 入れ先は、保存する内容には入れない(編集画面の状態だけ)。

import type { LpDoc } from "./doc";

/** 文書を変えた操作(入れ先の書き換えに使う)。leaf は「呼び出し側の申告」で、diffOps の中で確かめて、記録には残らない */
export type DocOp =
  | { k: "list-add"; sectionId: string; list: string; index: number; n: number }
  | { k: "list-remove"; sectionId: string; list: string; index: number }
  | { k: "list-move"; sectionId: string; list: string; from: number; to: number }
  | { k: "leaf"; sectionId: string }
  | { k: "section-remove"; sectionId: string }
  | { k: "section-unknown"; sectionId: string }
  | { k: "unknown" };

/** 保存待ちの写真の入れ先: セクション(ID)と、その中の写真の場所("categories.1.rows.0.photo")。null = 入れない */
export type PhotoTarget = { sectionId: string; path: string };

/** 保存待ちの控え: 入れ先(null = 入れない)と、選んだときまでに数えていた操作の数(これ以降の操作だけを当てはめる) */
export type PhotoSlot = { target: PhotoTarget | null; seq: number };

const isIndex = (s: string | undefined): s is string => s !== undefined && /^\d+$/.test(s);

/** 一覧の項目の番号を、操作に合わせてずらす(null = その項目は無くなった) */
function shiftIndex(i: number, op: DocOp): number | null {
  if (op.k === "list-add") return i >= op.index ? i + op.n : i;
  if (op.k === "list-remove") return i === op.index ? null : i > op.index ? i - 1 : i;
  if (op.k === "list-move") {
    if (i === op.from) return op.to;
    if (op.from < op.to && i > op.from && i <= op.to) return i - 1;
    if (op.from > op.to && i >= op.to && i < op.from) return i + 1;
  }
  return i;
}

/** 入れ先を、1 つの操作に合わせて書き換える。null = 入れない */
export function rebase(t: PhotoTarget | null, op: DocOp): PhotoTarget | null {
  if (!t) return null;
  switch (op.k) {
    case "unknown":
      return null;
    case "section-remove":
    case "section-unknown":
      return op.sectionId === t.sectionId ? null : t;
    case "leaf":
      return t;
    default: {
      if (op.sectionId !== t.sectionId) return t;
      const list = op.list.split(".");
      const segs = t.path.split(".");
      // 入れ先が、その一覧の項目の中にあるか(一覧の場所が頭に一致し、次が番号)
      if (segs.length <= list.length || !list.every((s, i) => segs[i] === s) || !isIndex(segs[list.length])) return t;
      const next = shiftIndex(Number(segs[list.length]), op);
      if (next === null) return null;
      segs[list.length] = String(next);
      return { sectionId: t.sectionId, path: segs.join(".") };
    }
  }
}

/** 入れ先を、操作の列(古い順)に合わせて書き換える */
export const rebaseAll = (t: PhotoTarget | null, ops: readonly DocOp[]): PhotoTarget | null => ops.reduce(rebase, t);

/** 保存待ちの控えの、いまの入れ先。ops = 控えを作ったあとに起きた操作の列(古い順) */
export const resolveSlot = (slot: PhotoSlot, ops: readonly DocOp[]): PhotoTarget | null => rebaseAll(slot.target, ops);

// ---- 文書を変えたとき: 記録する操作を決める ----

/** 形だけの署名(配列の長さ・キー。文字や写真の値は見ない)。文字・写真だけの書き換えなら変わらない */
function shapeSig(v: unknown): string {
  if (Array.isArray(v)) return `[${v.length}:${v.map(shapeSig).join(",")}]`;
  if (v && typeof v === "object") {
    const o = v as Record<string, unknown>;
    return `{${Object.keys(o).sort().map((k) => `${k}:${shapeSig(o[k])}`).join(",")}}`;
  }
  return "v";
}

/** 内容の中の指定の場所の配列(無ければ undefined) */
function at(props: unknown, path: string): unknown {
  return path ? path.split(".").reduce<unknown>((o, k) => (o && typeof o === "object" ? (o as Record<string, unknown>)[k] : undefined), props) : props;
}

/** 内容から、ある場所を空(null)にした複製(その一覧の外が変わっていないかの確認用) */
function without(props: unknown, path: string): unknown {
  const copy = structuredClone(props);
  const segs = path.split(".");
  let o: unknown = copy;
  for (const k of segs.slice(0, -1)) o = o && typeof o === "object" ? (o as Record<string, unknown>)[k] : undefined;
  if (o && typeof o === "object") (o as Record<string, unknown>)[segs[segs.length - 1]] = null;
  return copy;
}

/** 1 つのセクションの変更が、申告(hints)どおりか。形の署名で確かめる。申告どおりでなければ false */
function verifyHints(before: unknown, after: unknown, hints: readonly DocOp[]): boolean {
  const lists = hints.filter((h) => h.k === "list-add" || h.k === "list-remove" || h.k === "list-move");
  if (!lists.length) return shapeSig(before) === shapeSig(after);
  const path = (lists[0] as { list: string }).list;
  if (!lists.every((h) => (h as { list: string }).list === path)) return false;
  const was = at(before, path);
  const now = at(after, path);
  if (!Array.isArray(was) || !Array.isArray(now)) return false;
  const expected = lists.reduce((n, h) => n + (h.k === "list-add" ? h.n : h.k === "list-remove" ? -1 : 0), was.length);
  if (now.length !== expected) return false;
  return shapeSig(without(before, path)) === shapeSig(without(after, path));
}

/**
 * 文書の変更(before → after)を、入れ先の書き換えに使う操作の列にする(並びを変えない変更は空)。
 * hints = 呼び出し側が申告する、セクションの中の操作(項目の追加・削除・移動、文字・写真だけの書き換え = leaf)。申告は、形の署名で確かめる。
 * 申告が無い・確かめられない変更(元に戻す・AI の反映・並びのまとめた置き換えなど)は、そのセクションの入れ先を「入れない」にする。
 * セクションの順番の入れ替え・追加・複製は、入れ先に関係しない(ID で追う)。消えたセクションは section-remove
 */
export function diffOps(before: LpDoc, after: LpDoc, hints: readonly DocOp[] = []): DocOp[] {
  if (before === after || before.sections === after.sections) return [];
  const out: DocOp[] = [];
  const now = new Map(after.sections.map((s) => [s.id, s]));
  const was = new Map(before.sections.map((s) => [s.id, s]));
  for (const s of before.sections) if (!now.has(s.id)) out.push({ k: "section-remove", sectionId: s.id });
  for (const s of after.sections) {
    const b = was.get(s.id);
    if (!b || b.props === s.props) continue; // 新しいセクション・内容が同じもの(順番・表示/非表示・デザイン案だけの変更)は、入れ先に関係しない
    const mine = hints.filter((h) => "sectionId" in h && h.sectionId === s.id);
    if (mine.length && verifyHints(b.props, s.props, mine)) out.push(...mine.filter((h) => h.k !== "leaf"));
    else out.push({ k: "section-unknown", sectionId: s.id });
  }
  return out;
}

/** 文書の変更を記録する操作の列にする。hints = undefined は「申告できない変更」(元に戻す・やり直す): 保存待ちの写真は、すべて「入れない」 */
export function opsFor(before: LpDoc, after: LpDoc, hints: readonly DocOp[] | undefined): DocOp[] {
  if (before === after) return [];
  return hints === undefined ? [{ k: "unknown" }] : diffOps(before, after, hints);
}

/** placePhotos(core/edit.ts)で写真を入れたときの、操作の申告: 写真の差し替え(leaf)と、ギャラリーの 2 枚目以降の追加(list-add) */
export const placeHints = (sectionId: string, placed: { addedAt: { list: string; index: number; n: number } | null } | null): DocOp[] =>
  placed ? [{ k: "leaf", sectionId }, ...(placed.addedAt ? [{ k: "list-add" as const, sectionId, ...placed.addedAt }] : [])] : [];
