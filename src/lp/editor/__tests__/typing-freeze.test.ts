// 文字を打っている間の判定の固定を、いつやめるか(typing-freeze.ts)。文書の「同じもの」かどうか(同一性)で、打った変更とそれ以外を見分ける
import { describe, expect, it } from "vitest";
import { starterDoc, type LpDoc } from "@/lp/core/doc";
import { setHidden, setSectionProp } from "@/lp/core/edit";
import { blurAction, checkTyping, noteTyped, startTracking, type TypingTrack } from "../typing-freeze";

const D0: LpDoc = starterDoc(() => "a");
const step = (d: LpDoc, text: string): LpDoc => ({ ...d, meta: { ...d.meta, title: text } }); // 内容の違う別の文書(中身は何でもよい)

/** 描き直しのたびの確かめを、順に流す小さな実行器 */
function run() {
  let track: TypingTrack = startTracking(D0);
  return {
    /** 欄が変更を出した(打った) */
    type: (next: LpDoc) => void (track = noteTyped(track, next)),
    /** 描き直した(文書 doc。欄は connected = 画面にある) */
    render: (doc: LpDoc, connected = true) => {
      const r = checkTyping(track, doc, connected);
      track = r.track;
      return r.release;
    },
  };
}

describe("打っている間: 固定を続ける", () => {
  it("同じ欄で打ち続ける(1 文字ごとに描き直す)", () => {
    const t = run();
    const d1 = step(D0, "a");
    const d2 = step(d1, "ab");
    t.type(d1);
    expect(t.render(d1)).toBe(false);
    t.type(d2);
    expect(t.render(d2)).toBe(false);
  });
  it("描き直す前に、続けて打っても(最後の文書だけが描かれる)続ける", () => {
    const t = run();
    const d1 = step(D0, "a");
    const d2 = step(d1, "ab");
    t.type(d1);
    t.type(d2);
    expect(t.render(d2)).toBe(false);
  });
  it("文書が変わらない描き直し(別の状態の更新)では、やめない", () => {
    const t = run();
    expect(t.render(D0)).toBe(false);
  });
});

describe("固定をやめる", () => {
  it("打っていた欄が画面から消えたとき(文書が同じでも・変わっていても)", () => {
    expect(run().render(D0, false)).toBe(true);
    const t = run();
    const d1 = step(D0, "a");
    t.type(d1);
    expect(t.render(d1, false)).toBe(true);
  });
  it("打った変更以外で文書が変わったとき(項目の削除・セクションの削除・非表示・並べ替え・AI の反映・履歴の復元)", () => {
    const others: LpDoc[] = [
      { ...D0, sections: D0.sections.slice(1) }, // セクションの削除
      { ...D0, sections: [...D0.sections].reverse() }, // 並べ替え
      setHidden(D0, D0.sections[0].id, true), // 非表示
      step(D0, "ai"), // AI の反映(セクションの差し替え)
      step(D0, "restore"), // 履歴の復元(文書ごとの置き換え)
    ];
    for (const next of others) {
      const t = run();
      expect(t.render(next), JSON.stringify(next.meta)).toBe(true);
    }
  });
  it("打った直後でも、そのあとに別の変更が来たら(打った結果とは別の文書)やめる", () => {
    const t = run();
    const typedDoc = step(D0, "a");
    t.type(typedDoc);
    expect(t.render(step(D0, "other"))).toBe(true);
  });
  it("元に戻す・やり直す: 前に打った結果の文書に戻っても、打った変更とは見なさない", () => {
    const t = run();
    const d1 = step(D0, "a");
    const d2 = step(d1, "ab");
    t.type(d1);
    expect(t.render(d1)).toBe(false);
    t.type(d2);
    expect(t.render(d2)).toBe(false);
    expect(t.render(d1)).toBe(true); // 元に戻す(d2 → d1。d1 は前に打った結果だが、いま打ったものではない)
    expect(t.render(d2)).toBe(true); // やり直す(d1 → d2)
    expect(t.render(D0)).toBe(true); // さらに元に戻す
  });
  it("元に戻す・やり直すが、打った直後の文書と同じものに戻っても(打った結果は 1 回で使い切る)", () => {
    const t = run();
    const d1 = step(D0, "a");
    t.type(d1);
    expect(t.render(d1)).toBe(false);
    expect(t.render(D0)).toBe(true); // 元に戻す
    expect(t.render(d1)).toBe(true); // やり直す = 打った結果の文書だが、打ったのではない
  });
});

describe("本物の編集の関数との組み合わせ", () => {
  it("セクションの非表示は、打った変更ではない。文字を打った結果は、打った変更", () => {
    const doc = starterDoc(() => "a");
    const first = doc.sections[0];
    const typed = setSectionProp(doc, first.id, "heading", "x");
    const t = run();
    t.type(typed);
    expect(t.render(typed)).toBe(false);
    const hidden = setHidden(typed, first.id, true);
    expect(t.render(hidden)).toBe(true);
  });
});

describe("blurAction: フォーカスが外れたとき、固定を続けるか", () => {
  it("欄 → 道具(太字・リンクの道具・リンクの窓)・道具 → 欄・道具の中の移動は、続ける(欄を離れた扱いにしない)", () => {
    expect(blurAction("field", "tool")).toBe("keep");
    expect(blurAction("tool", "field")).toBe("keep");
    expect(blurAction("tool", "tool")).toBe("keep");
  });
  it("欄 → ほかの場所・別の欄・何も無い、道具 → ほかの場所・何も無い は、やめて数え直す", () => {
    expect(blurAction("field", "other")).toBe("release");
    expect(blurAction("field", "field")).toBe("release"); // 次の欄で、あらためて固定する
    expect(blurAction("tool", "other")).toBe("release");
  });
  it("欄でも道具でもない場所のフォーカスは、関係しない", () => {
    for (const to of ["field", "tool", "other"] as const) expect(blurAction("other", to)).toBe("ignore");
  });
});
