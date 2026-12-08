// 文字の直接入力(EditableText)の「上限で止める」処理の本体。DOM を直接触らない(アダプター経由)ので、イベントの順序をテストで再現できる。
// 守ること: 上限に達していても、入力した位置の前後に元からあった文字は消さない。入る分だけ入れ、カーソルは入力した位置に残す。
// 直すときは、ブラウザの編集(execCommand)で置き換える(欄の中身を丸ごと書き換えると、ブラウザの「元に戻す」の履歴が消えるため)。
// 上限を超えた状態は、一瞬だけ「元に戻す」の履歴に残る(変換の確定そのもの)。元に戻す・やり直すでその状態に着いたら、もう 1 回進めて飛び越える。
// 入力の前後の形が合わない想定外の入力で上限を超えたときは、末尾を切らずに、入力の直前の値へ戻す
import { clampText } from "@/lp/core/edit";

/** 入力の直前の状態(文字と、選択範囲の位置。start = end ならカーソルだけ) */
export type Snap = { text: string; start: number; end: number };

/** 欄とのやりとり。本物では contentEditable の要素、テストでは偽物 */
export type Adapter = {
  /** いまの「打った文字」(改行は \n)。ブラウザが末尾に足す補助の改行は含めない */
  read(): string;
  /** いまの選択範囲。欄の中に無ければ null */
  selection(): { start: number; end: number } | null;
  /** 打った文字の [from, to) を insert に置き換えて、カーソルを caret の位置に置く(ブラウザの入力と同じ扱い。元に戻すに残る。補助の改行は、書く側が足す) */
  replace(from: number, to: number, insert: string, caret: number): void;
  /** いまの選択範囲を text に置き換える(ブラウザの入力と同じ扱い。元に戻すに残る) */
  insert(text: string): void;
  /** ブラウザの「元に戻す」「やり直す」を 1 回進める */
  history(dir: "undo" | "redo"): void;
};

// 欄の中身(DOM)と「打った文字」の対応。
// ブラウザは、文字が改行で終わるとき、カーソルを次の行に置くために補助の改行をもう 1 つ末尾に入れる(Enter を押した直後・消したあとなど)。
// これは打った文字ではないので、数えない・保存しない。欄の外とのやりとり(文字数・カーソル位置・onChange・保存)は、すべて「打った文字」で行う。
/** 欄の中身(DOM の文字。改行は \n)から、打った文字を取り出す: 末尾の改行を 1 つだけ補助とみなす */
export const fromDom = (dom: string): string => (dom.endsWith("\n") ? dom.slice(0, -1) : dom);
/** 打った文字を、欄に書く形にする: 改行で終わるときだけ、補助の改行を 1 つ足す(ブラウザが入れる形と同じ。保存してある値の末尾の改行は、そのまま残る) */
export const toDom = (text: string): string => (text.endsWith("\n") ? text + "\n" : text);

/** あと何文字入れられるか(選択している文字は置き換わるので数えない)。上限なしは Infinity */
export function roomOf(snap: Snap, max: number | null): number {
  return max === null ? Infinity : Math.max(0, max - (snap.text.length - (snap.end - snap.start)));
}

/** 上限を超えた入力の直し方: [from, to) を insert に置き換えると、text になる(カーソルは caret) */
export type Fix = { text: string; caret: number; from: number; to: number; insert: string };

/**
 * 入力のあとに上限を超えていたら、入力の直前の状態(snap)から「入力された文字」を取り出し、入る分だけ入れ直した結果を返す。
 * 超えていなければ null。直前の状態と合わないとき(想定外の操作)は、末尾を切らずに、入力の直前の値へ戻す(fallback = 直前の状態が無いときの、最後に確かだった値)。
 * 戻す先がまったく無いとき(開いて最初の入力など)だけ、末尾を切る
 */
export function recover(snap: Snap | null, current: string, max: number | null, fallback: Snap | null = null): Fix | null {
  if (max === null || current.length <= max) return null;
  if (snap) {
    const prefix = snap.text.slice(0, snap.start);
    const suffix = snap.text.slice(snap.end);
    if (current.length >= prefix.length + suffix.length && current.startsWith(prefix) && current.endsWith(suffix)) {
      const inserted = current.slice(prefix.length, current.length - suffix.length);
      const kept = clampText(inserted, roomOf(snap, max));
      return { text: prefix + kept + suffix, caret: prefix.length + kept.length, from: prefix.length, to: current.length - suffix.length, insert: kept };
    }
  }
  const base = snap ?? fallback;
  if (base) return { text: base.text, caret: Math.min(base.start, base.text.length), from: 0, to: current.length, insert: base.text };
  const cut = clampText(current, max);
  return { text: cut, caret: cut.length, from: cut.length, to: current.length, insert: "" };
}

export type BeforeInput = { inputType: string; data: string | null; isComposing: boolean; preventDefault(): void };
export type InputEv = { isComposing: boolean; inputType?: string };

/** 欄ひとつ分の入力の状態(直前の状態・変換中か)と、各イベントの処理 */
export function createEditable(adapter: Adapter, getMax: () => number | null) {
  let snap: Snap | null = null;
  let composing = false;
  /** 最後に、上限の中に収まっていた値(直前の状態が無いときの戻し先) */
  let committed: Snap | null = null;
  /** 元に戻す・やり直すを、こちらから進めている間(そこで出る input は、数えない) */
  let stepping = false;
  /** 選択範囲(打った文字の範囲に収める。補助の改行の後ろにカーソルがあっても、末尾として扱う) */
  const selection = () => {
    const s = adapter.selection();
    if (!s) return null;
    const n = adapter.read().length;
    return { start: Math.min(s.start, n), end: Math.min(s.end, n) };
  };
  const capture = () => {
    const s = selection();
    snap = s ? { text: adapter.read(), start: s.start, end: s.end } : null;
  };
  /** 入力のあとの後始末: 上限を超えていたら入れ直す。入れ直したか、そのままかを問わず、いまの文字を返す */
  const settle = (): string => {
    const max = getMax();
    const r = recover(snap, adapter.read(), max, committed);
    if (r) adapter.replace(r.from, r.to, r.insert, r.caret);
    capture();
    const text = adapter.read();
    if (max === null || text.length <= max) {
      const s = selection();
      committed = { text, start: s?.start ?? text.length, end: s?.end ?? text.length };
    }
    return text;
  };
  /** 入る分だけ入れる(入らなければ何もしない) */
  const insertWithin = (text: string) => {
    const s = selection();
    if (!s) return;
    const fit = clampText(text, roomOf({ text: adapter.read(), ...s }, getMax()));
    if (fit) adapter.insert(fit);
  };
  return {
    compositionStart() {
      composing = true;
      capture(); // 変換を始める前の値と選択範囲
    },
    /** 変換の確定: 確定した文字のうち入る分だけ残し、元からあった前後の文字は消さない */
    compositionEnd(): string {
      composing = false;
      return settle();
    },
    /** 入力の直前。入りきらない入力は、ここで止める(入る分だけ入れる) */
    beforeInput(ev: BeforeInput) {
      if (composing || ev.isComposing) return;
      capture();
      const max = getMax();
      if (max === null || !snap) return;
      const kind = ev.inputType;
      const typed = kind === "insertText" ? ev.data : kind === "insertParagraph" || kind === "insertLineBreak" ? "\n" : null;
      if (!typed) return; // 貼り付け・取り消しなどは、input のあとに settle で直す(貼り付けは paste で先に処理する)
      if (typed.length <= roomOf(snap, max)) return;
      ev.preventDefault();
      insertWithin(typed);
    },
    /** 入力のあと(変換中は何もしない)。いまの文字を返す。変換中・元に戻す途中の入力は null */
    input(ev: InputEv): string | null {
      if (composing || ev.isComposing || stepping) return null;
      // 元に戻す・やり直すで、上限を超えた(一瞬だけ履歴に残った)状態に着いたら、もう 1 回進めて飛び越える。
      // 飛び越えたあとが元に戻す前と同じ文字なら(入る分が無かった変換の確定)、押しても何も起きないので、もう 1 回進める
      if (ev.inputType === "historyUndo" || ev.inputType === "historyRedo") {
        const max = getMax();
        const dir = ev.inputType === "historyUndo" ? "undo" : "redo";
        const before = committed?.text;
        let skipped = false;
        stepping = true;
        try {
          for (let i = 0; i < 4; i++) {
            const t = adapter.read();
            if (max !== null && t.length > max) skipped = true;
            else if (!(skipped && t === before)) break;
            else skipped = false;
            adapter.history(dir);
          }
        } finally {
          stepping = false;
        }
      }
      return settle();
    },
    /** 貼り付け(文字だけ)。入る分だけ入れる */
    paste(text: string) {
      capture();
      insertWithin(text);
    },
  };
}
