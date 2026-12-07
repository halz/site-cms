// 文字の直接入力(EditableText)の「上限で止める」処理の本体。DOM を直接触らない(アダプター経由)ので、イベントの順序をテストで再現できる。
// 守ること: 上限に達していても、入力した位置の前後に元からあった文字は消さない。入る分だけ入れ、カーソルは入力した位置に残す。
import { clampText } from "@/lp/core/edit";

/** 入力の直前の状態(文字と、選択範囲の位置。start = end ならカーソルだけ) */
export type Snap = { text: string; start: number; end: number };

/** 欄とのやりとり。本物では contentEditable の要素、テストでは偽物 */
export type Adapter = {
  /** いまの文字(改行は \n) */
  read(): string;
  /** いまの選択範囲。欄の中に無ければ null */
  selection(): { start: number; end: number } | null;
  /** 文字をまるごと書き換えて、カーソルを caret の位置に置く */
  write(text: string, caret: number): void;
  /** いまの選択範囲を text に置き換える(ブラウザの入力と同じ扱い。元に戻すに残る) */
  insert(text: string): void;
};

/** あと何文字入れられるか(選択している文字は置き換わるので数えない)。上限なしは Infinity */
export function roomOf(snap: Snap, max: number | null): number {
  return max === null ? Infinity : Math.max(0, max - (snap.text.length - (snap.end - snap.start)));
}

/**
 * 入力のあとに上限を超えていたら、入力の直前の状態(snap)から「入力された文字」を取り出し、入る分だけ入れ直した結果を返す。
 * 超えていなければ null。直前の状態と合わないとき(想定外の操作)は、末尾を切るだけにする
 */
export function recover(snap: Snap | null, current: string, max: number | null): { text: string; caret: number } | null {
  if (max === null || current.length <= max) return null;
  if (snap) {
    const prefix = snap.text.slice(0, snap.start);
    const suffix = snap.text.slice(snap.end);
    if (current.length >= prefix.length + suffix.length && current.startsWith(prefix) && current.endsWith(suffix)) {
      const inserted = current.slice(prefix.length, current.length - suffix.length);
      const kept = clampText(inserted, roomOf(snap, max));
      return { text: prefix + kept + suffix, caret: prefix.length + kept.length };
    }
  }
  const cut = clampText(current, max);
  return { text: cut, caret: cut.length };
}

export type BeforeInput = { inputType: string; data: string | null; isComposing: boolean; preventDefault(): void };

/** 欄ひとつ分の入力の状態(直前の状態・変換中か)と、各イベントの処理 */
export function createEditable(adapter: Adapter, getMax: () => number | null) {
  let snap: Snap | null = null;
  let composing = false;
  const capture = () => {
    const s = adapter.selection();
    snap = s ? { text: adapter.read(), start: s.start, end: s.end } : null;
  };
  /** 入力のあとの後始末: 上限を超えていたら入れ直す。入れ直したか、そのままかを問わず、いまの文字を返す */
  const settle = (): string => {
    const r = recover(snap, adapter.read(), getMax());
    if (r) adapter.write(r.text, r.caret);
    capture();
    return adapter.read();
  };
  /** 入る分だけ入れる(入らなければ何もしない) */
  const insertWithin = (text: string) => {
    const s = adapter.selection();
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
    /** 入力のあと(変換中は何もしない)。いまの文字を返す。変換中は null */
    input(ev: { isComposing: boolean }): string | null {
      if (composing || ev.isComposing) return null;
      return settle();
    },
    /** 貼り付け(文字だけ)。入る分だけ入れる */
    paste(text: string) {
      capture();
      insertWithin(text);
    },
  };
}
