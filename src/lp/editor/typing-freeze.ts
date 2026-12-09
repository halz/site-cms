// 文字を打っている間の「余白の判定の固定」を、いつやめるか(canvas.tsx が使う純関数)。
// 打っている間は、短い・通常・長いの判定を打ち始めの値に固定する(字数が 160 字の境目をまたいでも、本文が動かない)。
// ただし、固定は「打っている」間だけのもの。次のときは、固定をやめて、いまの内容で数え直す:
//   ・打っていた欄が画面から消えた(項目の削除・セクションの削除・並べ替えモードなど。消えた欄は blur を出さないので、欄を離れた扱いにならない)
//   ・打った変更以外で内容が変わった(項目・セクションの削除・非表示・並べ替え・元に戻す・やり直す・AI の反映・履歴の復元など。欄にフォーカスが残っていても)
// 「打った変更」は、欄が出した変更の結果の文書(typed)と同じものだけ。元に戻す・やり直すは、前に打った結果の文書に戻ることがあるので、
// 打った結果は 1 回で使い切る(取り違えない)

import type { LpDoc } from "@/lp/core/doc";

export type TypingTrack = {
  /** 固定中に、確かめ済みの文書 */
  checked: LpDoc;
  /** 直前に欄が出した変更の結果の文書(まだ確かめていないもの。無ければ null) */
  typed: LpDoc | null;
};

/** 固定を始める(または固定していない間の控え): いまの文書を確かめ済みにする */
export const startTracking = (doc: LpDoc): TypingTrack => ({ checked: doc, typed: null });

/** 欄が変更を出した(結果の文書 next) */
export const noteTyped = (t: TypingTrack, next: LpDoc): TypingTrack => ({ ...t, typed: next });

/** 描き直したあとの確かめ。release = 固定をやめる。連続した確かめの間は、返した track を引き継ぐ */
export function checkTyping(t: TypingTrack, doc: LpDoc, editorConnected: boolean): { release: boolean; track: TypingTrack } {
  if (doc === t.checked) return { release: !editorConnected, track: t };
  const byTyping = doc === t.typed;
  return { release: !editorConnected || !byTyping, track: { checked: doc, typed: null } };
}
