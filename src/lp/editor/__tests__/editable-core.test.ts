// 文字の直接入力(上限で止める)のイベントを通したテスト。
// 本物の欄(contentEditable)のかわりに、ブラウザと同じ順序でイベントを出す偽の欄を使う
// (beforeinput → 文字の書き換え → input。日本語入力は compositionstart → 変換中の input → compositionend)。
// 守ること: 上限でも、入力した位置の前後に元からあった文字は消えない。入る分だけ入り、カーソルは入力した位置に残る。
// 偽の欄は、ブラウザと同じく「改行で終わるとき、末尾に補助の改行をもう 1 つ足す」(Enter を末尾で押すと "abc" → "abc\n\n")。
// 文字数・カーソル位置・onChange・保存は、補助を除いた「打った文字」で行う
import { describe, expect, it } from "vitest";
import { type BeforeInput, createEditable, fromDom, recover, roomOf, toDom } from "../editable-core";

type State = { text: string; start: number; end: number };

/**
 * ブラウザの欄の動きを真似た偽の欄(元に戻す・やり直すの履歴つき)。
 * st は欄の中身(DOM)そのもの: 補助の改行を含む。value() が「打った文字」。
 * saved = true なら、保存してある値を開いた状態(補助の改行つきで書かれる)から始める
 */
function field(text: string, start: number, end = start, max: number | null = 12, saved = false) {
  const st: State = { text: saved ? toDom(text) : text, start, end };
  const undoStack: State[] = [];
  const redoStack: State[] = [];
  const changes: string[] = []; // onChange に渡る値
  const core = createEditable(
    {
      read: () => fromDom(st.text),
      selection: () => ({ start: st.start, end: st.end }),
      // ブラウザの編集(execCommand)で置き換えるので、元に戻すの履歴に 1 手として残る
      replace: (from, to, ins, caret) => {
        const cur = fromDom(st.text);
        undoStack.push({ ...st });
        redoStack.length = 0;
        Object.assign(st, { text: toDom(cur.slice(0, from) + ins + cur.slice(to)), start: caret, end: caret });
      },
      insert: (t) => typeText("insertText", t),
      // execCommand("undo" / "redo")。ブラウザと同じく、すぐに input(historyUndo / historyRedo)が出る
      history: (dir) => (dir === "undo" ? undo() : redo()),
    },
    () => max,
  );
  const apply = (t: string) => {
    undoStack.push({ ...st });
    redoStack.length = 0;
    const before = st.text.slice(0, st.start);
    let after = st.text.slice(st.end);
    // 空の最後の行に文字を打つと、補助の改行はいらなくなる(Chrome: "abc\n|\n" に X → "abc\nX")
    if (after === "\n" && before.endsWith("\n") && !t.endsWith("\n")) after = "";
    st.text = before + t + after;
    st.start = st.end = st.start + t.length;
    // 文字が改行で終わる形になったら、補助の改行を足す(カーソルは足した改行の前)
    if (st.text.endsWith("\n") && !st.text.endsWith("\n\n")) st.text += "\n";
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
  /** 1 字消す(Backspace) */
  function backspace() {
    const ev: BeforeInput = { inputType: "deleteContentBackward", data: null, isComposing: false, preventDefault: () => {} };
    core.beforeInput(ev);
    undoStack.push({ ...st });
    redoStack.length = 0;
    if (st.start === st.end) st.start = Math.max(0, st.start - 1);
    st.text = st.text.slice(0, st.start) + st.text.slice(st.end);
    st.end = st.start;
    const v = core.input({ isComposing: false });
    if (v !== null) changes.push(v);
  }
  function undo() {
    const prev = undoStack.pop();
    if (!prev) return;
    redoStack.push({ ...st });
    Object.assign(st, prev);
    const v = core.input({ isComposing: false, inputType: "historyUndo" });
    if (v !== null) changes.push(v);
  }
  function redo() {
    const next = redoStack.pop();
    if (!next) return;
    undoStack.push({ ...st });
    Object.assign(st, next);
    const v = core.input({ isComposing: false, inputType: "historyRedo" });
    if (v !== null) changes.push(v);
  }
  return {
    st,
    changes,
    /** 打った文字(補助の改行を除く) */
    value: () => fromDom(st.text),
    backspace,
    /** 何も変えない input(開いただけ・フォーカスなど) */
    idle() {
      const v = core.input({ isComposing: false });
      if (v !== null) changes.push(v);
    },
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
    undo,
    redo,
    /** 想定外の入力: 入力のあとの欄の中身が、入力の前の形と合わない(自動修正・音声入力などで、別の場所も変わる) */
    unexpected(t: string) {
      core.beforeInput({ inputType: "insertReplacementText", data: null, isComposing: false, preventDefault: () => {} });
      undoStack.push({ ...st });
      redoStack.length = 0;
      Object.assign(st, { text: toDom(t), start: t.length, end: t.length });
      const v = core.input({ isComposing: false, inputType: "insertReplacementText" });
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

describe("上限を超えた変換を一部だけ入れた直後の「元に戻す」(持ち越し課題)", () => {
  const text = "1234567890あ"; // 11 字 / 上限 12
  it("一部だけ入った直後に元に戻すと、変換する前の文字に戻る(上限を超えた確定の状態に止まらない)", () => {
    const f = field(text, 4);
    f.compose("日本語");
    expect(f.value()).toBe("1234日567890あ");
    f.undo();
    expect(f.value()).toBe(text);
    expect(f.changes.at(-1)).toBe(text);
    expect(f.undoDepth()).toBe(0); // これ以上戻る履歴は無い(変換前まで 1 回で戻った)
  });
  it("やり直すと、一部だけ入った状態に戻る。もう一度元に戻すと変換前", () => {
    const f = field(text, 4);
    f.compose("日本語");
    f.undo();
    f.redo();
    expect(f.value()).toBe("1234日567890あ");
    expect(f.changes.at(-1)).toBe("1234日567890あ");
    f.undo();
    expect(f.value()).toBe(text);
  });
  it("入る分が無くて変換前に戻ったあとも、元に戻すで 1 つ前の入力へ戻れる", () => {
    const f = field("12345678901", 11); // 11 字
    f.key("a"); // 12 字
    f.compose("日本語"); // 入らない → 変換前の状態に戻る
    expect(f.value()).toBe("12345678901a");
    f.undo(); // 変換は入らなかったので、押しても何も起きない状態にならず、1 つ前(a を打つ前)へ戻る
    expect(f.value()).toBe("12345678901");
  });
  it("貼り付け・キー入力で一部だけ入ったあとも、1 回の元に戻すで戻る", () => {
    const f = field(text, 4);
    f.paste("あいう");
    expect(f.value()).toBe("1234あ567890あ");
    f.undo();
    expect(f.value()).toBe(text);
  });
});

describe("想定外の入力で上限を超えたとき(末尾を切らない)", () => {
  it("入力の前後の形が合わないときは、入力の直前の値へ戻す。末尾の文字は消えない", () => {
    const f = field("1234567890あ", 4); // 11 字
    f.unexpected("ZZ" + "1234567890あ".slice(2) + "追加の文字"); // 先頭も末尾も変わった(入力の前後の形が合わない)
    expect(f.value()).toBe("1234567890あ");
    expect(f.st).toMatchObject({ start: 4, end: 4 });
    expect(f.changes.at(-1)).toBe("1234567890あ");
  });
  it("戻したあとも、元に戻すで 1 つ前へ戻れる(上限を超えた状態に止まらない)", () => {
    const f = field("1234567890あ", 4);
    f.key("X"); // 12 字
    f.unexpected("ZZ" + "1234X567890あ".slice(2) + "追加");
    expect(f.value()).toBe("1234X567890あ");
    f.undo(); // 超えた状態も、何も起きない 1 回も飛び越えて、X を打つ前へ
    expect(f.value()).toBe("1234567890あ");
  });
  it("選択範囲があるときは、選択を戻す", () => {
    const f = field("1234567890あ", 2, 5);
    f.unexpected("あ".repeat(30));
    expect(f.value()).toBe("1234567890あ");
    expect(f.st.start).toBe(2);
  });
});

describe("末尾の Enter(ブラウザが補助の改行を足す)", () => {
  it("上限 12・10 字の欄: 末尾で Enter → 1 字打てる(レビューの再現)", () => {
    const f = field("abcdefghij", 10);
    f.enter();
    expect(f.st.text).toBe("abcdefghij\n\n"); // 欄の中身は補助の改行つき
    expect(f.value()).toBe("abcdefghij\n"); // 打った文字は 11 字
    expect(f.st).toMatchObject({ start: 11, end: 11 }); // カーソルは補助の前(次の行)
    f.key("X");
    expect(f.value()).toBe("abcdefghij\nX"); // 12 字
    expect(f.value().length).toBe(12);
    expect(f.st).toMatchObject({ start: 12, end: 12 });
    expect(f.changes).toEqual(["abcdefghij\n", "abcdefghij\nX"]);
    f.key("Y"); // 上限
    expect(f.value()).toBe("abcdefghij\nX");
  });
  it("説明 100 字上限・98 字の欄: Enter で 99 字、あと 1 字打てる(QA の再現)", () => {
    const f = field("あ".repeat(98), 98, 98, 100);
    f.enter();
    expect(f.value().length).toBe(99);
    f.key("い");
    expect(f.value()).toBe("あ".repeat(98) + "\nい");
    expect(f.value().length).toBe(100);
    f.key("う");
    expect(f.value().length).toBe(100);
  });
  it("Enter を続けて押す: 打った分の空行は残る(消さない)。上限までは入る", () => {
    const f = field("abcdefghij", 10);
    f.enter();
    f.enter();
    expect(f.value()).toBe("abcdefghij\n\n"); // 12 字
    expect(f.changes.at(-1)).toBe("abcdefghij\n\n");
    f.enter(); // 入らない
    f.key("X");
    expect(f.value()).toBe("abcdefghij\n\n");
    // 上限が大きければ、連続した Enter はそのまま数えて残る
    const g = field("ab", 2, 2, 50);
    g.enter();
    g.enter();
    g.enter();
    expect(g.value()).toBe("ab\n\n\n");
    expect(g.changes).toEqual(["ab\n", "ab\n\n", "ab\n\n\n"]);
    g.key("c");
    expect(g.value()).toBe("ab\n\n\nc");
  });
  it("途中の空行は残る", () => {
    const f = field("a\n\nb", 5, 5, 50);
    f.key("c");
    expect(f.value()).toBe("a\n\nbc");
    expect(f.changes.at(-1)).toBe("a\n\nbc");
  });
  it("Enter のあと Backspace: 打った改行 1 つだけが消え、元の文字に戻る", () => {
    const f = field("abcdefghij", 10);
    f.enter();
    f.backspace();
    expect(f.value()).toBe("abcdefghij");
    expect(f.changes).toEqual(["abcdefghij\n", "abcdefghij"]);
    expect(f.st.start).toBe(10);
    f.enter(); // もう一度入れられる(数え違いが残らない)
    f.key("X");
    expect(f.value()).toBe("abcdefghij\nX");
  });
  it("Enter → 元に戻す: 1 回で Enter 前に戻り、補助の改行は残らない", () => {
    const f = field("abcdefghij", 10);
    f.enter();
    f.undo();
    expect(f.value()).toBe("abcdefghij");
    expect(f.changes.at(-1)).toBe("abcdefghij");
  });
});

describe("改行で終わる保存済みの値を開いて編集する", () => {
  it("開いただけ・何も変えない入力では、値は変わらない(末尾の改行を足さない・消さない)", () => {
    for (const saved of ["既存の値\n", "末尾が改行\n\n", "a\n\n\n", "\n"]) {
      const f = field(saved, 1, 1, 100, true);
      f.idle();
      expect(f.value()).toBe(saved);
      expect(f.changes).toEqual([saved]);
    }
  });
  it("別の場所を 1 字直しても、末尾の改行はそのまま", () => {
    for (const saved of ["既存の値\n", "末尾が改行\n\n"]) {
      const f = field(saved, 1, 1, 100, true);
      f.key("X");
      expect(f.value()).toBe(saved[0] + "X" + saved.slice(1));
      expect(f.changes.at(-1)).toBe(saved[0] + "X" + saved.slice(1));
      f.backspace();
      expect(f.changes.at(-1)).toBe(saved);
    }
  });
  it("上限いっぱいの値(末尾が改行)でも、前後の文字は消えず、末尾に入力もできない", () => {
    const saved = "12345678901\n"; // 12 字
    const f = field(saved, 12, 12, 12, true);
    f.key("X");
    f.enter();
    expect(f.value()).toBe(saved);
    expect(f.st.start).toBe(12);
    const g = field(saved, 3, 3, 12, true);
    g.key("X");
    expect(g.value()).toBe(saved);
    expect(g.st.start).toBe(3);
  });
  it("補助の改行の後ろにカーソルがあっても、末尾として扱う(数えない)", () => {
    const f = field("12345678901\n", 13, 13, 12, true); // 打った文字は 12 字。カーソルは補助の後ろ
    f.key("X");
    expect(f.value()).toBe("12345678901\n");
  });
  it("空きが 1 字ある、改行で終わる値: 末尾に 1 字入る", () => {
    const f = field("abcdefghij\n", 11, 11, 12, true); // 11 字
    f.key("X");
    expect(f.value()).toBe("abcdefghij\nX");
    expect(f.st).toMatchObject({ start: 12, end: 12 });
  });
});

describe("fromDom / toDom(欄の中身と打った文字の対応)", () => {
  it("書いて読むと、元の値に戻る(末尾の改行の数も変わらない)", () => {
    for (const v of ["", "a", "a\n", "a\n\n", "\n", "\n\n", "a\nb", "a\n\nb\n\n"]) {
      expect(fromDom(toDom(v))).toBe(v);
    }
  });
  it("補助だけの改行は、打った文字に含めない", () => {
    expect(fromDom("abc\n")).toBe("abc"); // 消したあとにブラウザが残す改行
    expect(fromDom("\n")).toBe("");
    expect(fromDom("abc\n\n")).toBe("abc\n");
    expect(fromDom("abc")).toBe("abc");
  });
});

describe("recover(入力の直前の状態と比べて直す)", () => {
  it("超えていなければ何もしない", () => {
    expect(recover({ text: "abc", start: 1, end: 1 }, "aXbc", 12)).toBeNull();
    expect(recover(null, "abc", null)).toBeNull();
  });
  it("直前の状態と合わないとき(想定外)は、末尾を切らずに、直前の値へ戻す", () => {
    expect(recover({ text: "zzzz", start: 1, end: 2 }, "abcdefg", 5)).toEqual({ text: "zzzz", caret: 1, from: 0, to: 7, insert: "zzzz" });
  });
  it("直前の状態が無いときは、最後に確かだった値へ戻す。戻す先が無いときだけ末尾を切る", () => {
    expect(recover(null, "abcdefg", 5, { text: "xyz", start: 3, end: 3 })).toEqual({ text: "xyz", caret: 3, from: 0, to: 7, insert: "xyz" });
    expect(recover(null, "abcdefg", 5)).toEqual({ text: "abcde", caret: 5, from: 5, to: 7, insert: "" });
  });
  it("入る分だけ入れ直すときは、置き換える範囲と入れる文字を返す(ブラウザの編集で置き換えるため)", () => {
    expect(recover({ text: "1234567890あ", start: 4, end: 4 }, "1234ABCDE567890あ", 12)).toEqual({ text: "1234A567890あ", caret: 5, from: 4, to: 9, insert: "A" });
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
