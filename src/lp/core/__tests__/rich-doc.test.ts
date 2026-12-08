// 太字・リンクを、文書の保存・文字数・サンプルの数え方・AI の答えにつなぐところ(core/rich.ts は rich.test.ts)
import { describe, expect, it } from "vitest";
import { defaultProps, type LpSection, type LpSectionOf, newSection, normalizeLpDoc, starterDoc } from "../doc";
import { applyProposal, lpAiPrompt, lpAiSystem } from "../ai";
import { clampText, setSectionProp, textLimit } from "../edit";
import { sampleHash, sampleLeft } from "../sample";

const doc = (sections: LpSection[]) => ({ ...starterDoc(() => "x"), sections });
const concept = (body: string, heading = "見出し") => ({ ...newSection("concept", "c1"), props: { ...defaultProps("concept"), heading, body } }) as LpSectionOf<"concept">;
const bodyOf = (d: ReturnType<typeof normalizeLpDoc>) => (d.sections[0].props as { body: string }).body;

describe("保存するときの正規化(normalizeLpDoc)", () => {
  it("記号が無い文章・記号が正しい文章は、1 文字も変わらない", () => {
    for (const body of ["ふつうの文章", "営業時間 *要予約*\\n", "a\\*b", "**太字**と[リンク](https://example.com)", "**太字", "[a](", "** 注 **"]) {
      expect(bodyOf(normalizeLpDoc(doc([concept(body)])))).toBe(body);
    }
  });
  it("使えない行き先のリンクは、保存のときに外れる(リンクの文字だけ残る)", () => {
    expect(bodyOf(normalizeLpDoc(doc([concept("見て[ここ](javascript:alert1)ね **太字**")])))).toBe("見てここね **太字**");
    expect(bodyOf(normalizeLpDoc(doc([concept("[x](data:text/html,aa)")])))).toBe("x");
  });
  it("太字・リンクを使えない欄(見出し)は、そのまま", () => {
    const d = normalizeLpDoc(doc([concept("b", "[x](javascript:alert1)")]));
    expect((d.sections[0].props as { heading: string }).heading).toBe("[x](javascript:alert1)");
  });
  it("何度通しても同じ(正規化済みの文書は変わらない)", () => {
    const once = normalizeLpDoc(doc([concept("見て[ここ](javascript:alert1)ね **太字** [a](/menu)")]));
    expect(normalizeLpDoc(once)).toEqual(once);
  });
});

describe("文字数の上限は、記号を含めた保存値の長さで数える", () => {
  it("textLimit は記号の有無で変わらない。記号を含めて上限を超える分は切られる", () => {
    const s = concept("x");
    const max = textLimit(s, "body")!;
    expect(max).toBe(2000);
    const bold = `**${"あ".repeat(max)}**`; // 記号を含めて max + 4 字
    const saved = normalizeLpDoc(setSectionProp(doc([s]), "c1", "body", bold)).sections[0] as LpSectionOf<"concept">;
    expect(saved.props.body === clampText(bold, max)).toBe(true); // 記号も数える。閉じの ** が切られる → 文字として残る
    expect(saved.props.body.length).toBe(max);
  });
  it("normalizeRich は、記号を足して上限を超えるような書き戻しをしない", () => {
    const body = "a*b".repeat(Math.floor(2000 / 3)) + "**x**"; // 上限ぎりぎり
    const d = normalizeLpDoc(doc([concept(body.slice(0, 2000))]));
    expect(bodyOf(d).length).toBeLessThanOrEqual(2000);
  });
});

describe("「サンプルのまま」の数え方", () => {
  it("記号を外した見える文字で見る(「◯」だけは数えない)。記号の中の ◯◯ は数える", () => {
    const only = concept("[◯](/menu)");
    const marks = concept("お電話は **◯◯** まで");
    expect(sampleLeft({ sections: [only], sample: undefined }).total).toBe(0);
    expect(sampleLeft({ sections: [{ ...marks, id: "c2" }], sample: undefined }).total).toBe(1);
  });
  it("見本の文章に太字を足して書き換えたら、サンプルのままではなくなる(指紋は保存値で照合)", () => {
    const text = "この文章は見本のままです。お店の言葉に書き換えてください。";
    const sample = { template: "t", hashes: { "c1.body": sampleHash(text) } };
    expect(sampleLeft({ sections: [concept(text)], sample }).total).toBe(1);
    expect(sampleLeft({ sections: [concept(`**この**${text.slice(2)}`)], sample }).total).toBe(0);
  });
});

describe("AI の案(applyProposal)と指示文", () => {
  const section = concept("[予約](/menu)は **こちら** から");
  const fields = (body: string) => ({ variant: "center", heading: "見出し", body });
  it("今の文章にある太字・リンクの記号は、残してよい", () => {
    const next = applyProposal(section, fields("**ご予約**は [こちら](/menu) から"), null) as LpSectionOf<"concept">;
    expect(next.props.body).toBe("**ご予約**は [こちら](/menu) から");
  });
  it("AI が作った行き先のリンクは外れる(文字と太字は残る)", () => {
    const next = applyProposal(section, fields("**ご予約**は [こちら](https://evil.example/x) から"), null) as LpSectionOf<"concept">;
    expect(next.props.body).toBe("**ご予約**は こちら から");
  });
  it("使えない行き先も外れる", () => {
    const next = applyProposal(section, fields("[こちら](javascript:alert1) から"), null) as LpSectionOf<"concept">;
    expect(next.props.body).toBe("こちら から");
  });
  it("AI に見せる今の内容には、記号がそのまま入る。指示文に、残す・増やさないことを書く", () => {
    const prompt = lpAiPrompt({ section, part: null, instruction: "短く", data: { shop: { name: "A", phone: "", address: "", openMin: 0, closeMin: 0, closedWeekdays: [] }, menus: [] }, pageTitle: "p" });
    expect(prompt).toContain("**こちら**");
    expect(prompt).toContain("[予約](/menu)");
    const sys = lpAiSystem("店");
    expect(sys).toContain("**太字**");
    expect(sys).toContain("消さない・増やさない");
    expect(sys).toContain("URL を新しく作らない");
  });
});
