// 文字の直接入力(上限で止める)のイベントを通したテスト。
// 本物の欄(contentEditable)のかわりに、ブラウザと同じ順序でイベントを出す偽の欄を使う
// (beforeinput → 文字の書き換え → input。日本語入力は compositionstart → 変換中の input → compositionend)。
// 守ること: 上限でも、入力した位置の前後に元からあった文字は消えない。入る分だけ入り、カーソルは入力した位置に残る
import { describe, expect, it } from "vitest";
import { type BeforeInput, createEditable, recover, roomOf } from "../editable-core";

type State = { text: string; start: number; end: number };

/** ブラウザの欄の動きを真似た偽の欄(元に戻す・やり直すの履歴つき) */
function field(text: string, start: number, end = start, max: number | null = 12) {
  const st: State = { text, start, end };
  const undoStack: State[] = [];
  const redoStack: State[] = [];
  const changes: string[] = []; // onChange に渡る値
  const core = createEditable(
    {
      read: () => st.text,
      selection: () => ({ start: st.start, end: st.end }),
      write: (t, c) => Object.assign(st, { text: t, start: c, end: c }),
      insert: (t) => typeText("insertText", t),
    },
    () => max,
  );
  const apply = (t: string) => {
    undoStack.push({ ...st });
    redoStack.length = 0;
    st.text = st.text.slice(0, st.start) + t + st.text.slice(st.end);
    st.start = st.end = st.start + t.length;
  };
  /** ブラウザの入力 1 回(beforeinput → 反映 → input) */
  function typeText(inputType: string, data: string | null) {
    let prevented = false;
    const ev: BeforeInput = { inputType, data, isComposing: false, preventDefault: () => (prevented = true) };
    core.beforeInput(ev);
    if (prevented) return;
    apply(inputType === "insertParagraph" ? "\n" : (data ?? ""));
    const v = core.input({ isComposing: false });
    if (v !== null) changes.push(v);
  }
  return {
    st,
    changes,
    undoDepth: () => undoStack.length,
    key: (c: string) => typeText("insertText", c),
    enter: () => typeText("insertParagraph", null),
    /** 貼り付け(コンポーネントの onPaste と同じ: 既定の動作は止めて、入る分だけ入れる) */
    paste: (t: string) => core.paste(t),
    /** 想定外の入力(ドロップなど、事前に止められないもの) */
    raw: (t: string) => typeText("insertFromDrop", t),
    /** 日本語入力: 変換を始め、変換中の文字を入れ、確定する。composed = 変換中の文字(確定時と同じ) */
    compose(composed: string) {
      core.compositionStart();
      // 変換中は、文字をそのまま入れる(上限は見ない)。Chrome は変換中の input(isComposing)のあとに compositionend を出す
      apply(composed);
      expect(core.input({ isComposing: true })).toBeNull();
      const v = core.compositionEnd();
      changes.push(v);
    },
    undo() {
      const prev = undoStack.pop();
      if (!prev) return;
      redoStack.push({ ...st });
      Object.assign(st, prev);
      const v = core.input({ isComposing: false });
      if (v !== null) changes.push(v);
    },
    redo() {
      const next = redoStack.pop();
      if (!next) return;
      undoStack.push({ ...st });
      Object.assign(st, next);
      const v = core.input({ isComposing: false });
      if (v !== null) changes.push(v);
    },
  };
}

const AT_LIMIT = "123円45678901"; // 12 字

describe("上限に達している欄(12 字)で、途中に入力する", () => {
  it("キー入力: 受け付けず、元の文字もカーソルも変わらない(QA 再現 1)", () => {
    const f = field(AT_LIMIT, 2);
    f.key("9");
    expect(f.st).toEqual({ text: AT_LIMIT, start: 2, end: 2 });
    expect(f.undoDepth()).toBe(0); // 元に戻すの履歴にも残らない
  });
  it("末尾・先頭でも受け付けない", () => {
    for (const at of [0, 12]) {
      const f = field(AT_LIMIT, at);
      f.key("x");
      expect(f.st).toEqual({ text: AT_LIMIT, start: at, end: at });
    }
  });
  it("貼り付け: 入る分が無ければ何も入らない", () => {
    const f = field(AT_LIMIT, 5);
    f.paste("あいう");
    expect(f.st).toEqual({ text: AT_LIMIT, start: 5, end: 5 });
  });
  it("日本語入力の確定: 入る分が無ければ、変換前の状態に戻る(QA 再現 2)", () => {
    const f = field("123456789012", 6);
    f.compose("日本語");
    expect(f.st).toEqual({ text: "123456789012", start: 6, end: 6 });
    expect(f.changes.at(-1)).toBe("123456789012");
  });
  it("Enter(改行): 入らず、末尾の文字は消えない(QA 再現 3)", () => {
    const text = "あ".repeat(100);
    const f = field(text, 50, 50, 100);
    f.enter();
    expect(f.st).toEqual({ text, start: 50, end: 50 });
  });
  it("選択範囲の置き換え: 選んだ分だけ入れ替えられる(文字数は上限のまま)", () => {
    const f = field(AT_LIMIT, 2, 4); // 「3円」を選ぶ
    f.key("9");
    expect(f.st.text).toBe("129" + AT_LIMIT.slice(4));
    expect(f.st.text.length).toBe(11);
    expect(f.st.start).toBe(3);
    // 貼り付けは、選んだ 2 字 + 空き 0 = 2 字まで
    const g = field(AT_LIMIT, 2, 4);
    g.paste("ABCDE");
    expect(g.st.text).toBe("12AB" + AT_LIMIT.slice(4));
    expect(g.st).toMatchObject({ start: 4, end: 4 });
  });
  it("選択範囲を日本語入力で置き換える: 選んだ分と空きの合計まで", () => {
    const f = field("123456789012", 3, 6); // 「456」を選ぶ
    f.compose("日本語入力");
    expect(f.st.text).toBe("123日本語789012");
    expect(f.st).toMatchObject({ start: 6, end: 6 });
  });
});

describe("上限に空きが少しある欄(11 字 / 上限 12)", () => {
  const text = "1234567890あ"; // 11 字
  it("キー入力: 1 字だけ入り、前後の文字は残り、カーソルは入力の直後", () => {
    const f = field(text, 4);
    f.key("X");
    expect(f.st).toEqual({ text: "1234X567890あ", start: 5, end: 5 });
    f.key("Y"); // 上限に達した
    expect(f.st).toEqual({ text: "1234X567890あ", start: 5, end: 5 });
  });
  it("貼り付け: 入る分(1 字)だけ入る。元の末尾は残る", () => {
    const f = field(text, 4);
    f.paste("あいう");
    expect(f.st).toEqual({ text: "1234あ567890あ", start: 5, end: 5 });
  });
  it("日本語入力の確定: 入る分(1 字)だけ採用し、前後は残る。カーソルは確定した文字の直後", () => {
    const f = field(text, 4);
    f.compose("日本語");
    expect(f.st).toEqual({ text: "1234日567890あ", start: 5, end: 5 });
    expect(f.changes.at(-1)).toBe("1234日567890あ");
  });
  it("Enter(改行): 1 字だけの空きなら入り、そのあとは入らない", () => {
    const f = field(text, 4, 4, 12);
    f.enter();
    expect(f.st).toEqual({ text: "1234\n567890あ", start: 5, end: 5 });
    f.enter();
    expect(f.st.text).toBe("1234\n567890あ");
  });
  it("末尾への日本語入力・貼り付けも、入る分だけ", () => {
    const f = field(text, 11);
    f.compose("日本語");
    expect(f.st).toEqual({ text: text + "日", start: 12, end: 12 });
    const g = field(text, 11);
    g.paste("あいう");
    expect(g.st.text).toBe(text + "あ");
  });
});

describe("上限より十分短い欄は、いままでどおり", () => {
  it("途中への入力・貼り付け・日本語入力・Enter がそのまま入る(上限なしも同じ)", () => {
    for (const max of [100, null] as const) {
      const f = field("abcdef", 3, 3, max);
      f.key("X");
      expect(f.st).toEqual({ text: "abcXdef", start: 4, end: 4 });
      f.paste("YY");
      expect(f.st).toEqual({ text: "abcXYYdef", start: 6, end: 6 });
      f.compose("日本");
      expect(f.st).toEqual({ text: "abcXYY日本def", start: 8, end: 8 });
      f.enter();
      expect(f.st).toEqual({ text: "abcXYY日本\ndef", start: 9, end: 9 });
    }
  });
  it("onChange には、そのときの文字がそのまま渡る", () => {
    const f = field("ab", 1, 1, 50);
    f.key("X");
    f.key("Y");
    expect(f.changes).toEqual(["aXb", "aXYb"]);
  });
});

describe("元に戻す・やり直す", () => {
  it("途中への入力 → 元に戻す → やり直す が、前後の文字を保ったまま往復する", () => {
    const f = field("1234567890", 4); // 10 字
    f.key("X");
    f.key("Y"); // 12 字
    f.key("Z"); // 入らない(履歴にも残らない)
    expect(f.undoDepth()).toBe(2);
    f.undo();
    expect(f.st).toMatchObject({ text: "1234X567890" });
    f.undo();
    expect(f.st).toMatchObject({ text: "1234567890" });
    f.redo();
    expect(f.st.text).toBe("1234X567890");
    f.redo();
    expect(f.st.text).toBe("1234XY567890");
    expect(f.changes.at(-1)).toBe("1234XY567890");
  });
  it("上限に達していても、元に戻すで 1 字ずつ戻る(入らなかった入力は履歴に無い)", () => {
    const f = field(AT_LIMIT, 2);
    f.key("9");
    f.key("8");
    f.undo(); // 何も無いので変わらない
    expect(f.st.text).toBe(AT_LIMIT);
  });
});

describe("想定外の入力(ドロップなど、事前に止められないもの)", () => {
  it("入力の前後の文字を残して、入る分だけにする(貼り付けと同じ結果)", () => {
    const f = field("1234567890あ", 4); // 11 字
    f.raw("ABCDE");
    expect(f.st).toEqual({ text: "1234A567890あ", start: 5, end: 5 });
  });
});

describe("recover(入力の直前の状態と比べて直す)", () => {
  it("超えていなければ何もしない", () => {
    expect(recover({ text: "abc", start: 1, end: 1 }, "aXbc", 12)).toBeNull();
    expect(recover(null, "abc", null)).toBeNull();
  });
  it("直前の状態と合わないとき(想定外)は、末尾を切るだけ", () => {
    expect(recover({ text: "zzzz", start: 0, end: 0 }, "abcdefg", 5)).toEqual({ text: "abcde", caret: 5 });
    expect(recover(null, "abcdefg", 5)).toEqual({ text: "abcde", caret: 5 });
  });
  it("絵文字(2 つで 1 文字)の途中では切らない", () => {
    const r = recover({ text: "abcdefghij", start: 10, end: 10 }, "abcdefghij😀😀", 11)!;
    expect(r.text).toBe("abcdefghij");
    expect(r.text.length).toBeLessThanOrEqual(11);
  });
  it("roomOf: 選んだ文字は置き換わるので、空きに数える", () => {
    expect(roomOf({ text: "123456789012", start: 2, end: 5 }, 12)).toBe(3);
    expect(roomOf({ text: "123", start: 1, end: 1 }, null)).toBe(Infinity);
  });
});
