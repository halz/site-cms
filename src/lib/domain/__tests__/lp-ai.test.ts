import { describe, expect, it } from "vitest";
import { type LpSectionOf, starterDoc } from "../lp";
import { applyProposal, currentFields, LP_TEXT_PARTS, lpAiPrompt, partField, proposalSchema } from "../lp-ai";

const ids = () => {
  let n = 0;
  return () => `s${++n}`;
};
const doc = () => starterDoc(ids());
const hero = () => doc().sections[0] as LpSectionOf<"hero">;
const DATA = { shop: { name: "Rota Hair", phone: "", address: "", openMin: 600, closeMin: 1140, closedWeekdays: [] }, menus: [{ id: 1, name: "カット", category: "cut", price: 5500, durationMin: 60, description: null }] };

describe("AI の案を当てはめる", () => {
  it("セクション全体: 文章・デザイン案・ボタンの文字を変える。写真は今のまま", () => {
    const h = { ...hero(), props: { ...hero().props, image: "/site-assets/abc" } } as LpSectionOf<"hero">;
    const next = applyProposal(h, { variant: "split", eyebrow: "SPRING", title: "春の新しい私へ", lead: "カット 20% オフ", buttonLabel: "予約する", buttonKind: "tel" }, null) as LpSectionOf<"hero">;
    expect(next).toMatchObject({ id: h.id, type: "hero", variant: "split" });
    expect(next.props).toEqual({ eyebrow: "SPRING", title: "春の新しい私へ", lead: "カット 20% オフ", button: { label: "予約する", kind: "tel", url: "" }, image: "/site-assets/abc" });
  });

  it("パーツ指定: その 1 か所だけ変える(AI がほかを変えていても使わない)", () => {
    const h = hero();
    const next = applyProposal(h, { variant: "photo", eyebrow: "X", title: "新しい見出し", lead: "変えないはず", buttonLabel: "Y", buttonKind: "tel" }, "title") as LpSectionOf<"hero">;
    expect(next.variant).toBe(h.variant);
    expect(next.props.title).toBe("新しい見出し");
    expect(next.props.lead).toBe(h.props.lead);
    expect(next.props.button).toEqual(h.props.button);
    const btn = applyProposal(h, { buttonLabel: "今すぐ予約" }, "button.label") as LpSectionOf<"hero">;
    expect(btn.props.button.label).toBe("今すぐ予約");
  });

  it("型の違う値・知らないデザイン案・危ない値は使わない(保存のときと同じ検査)", () => {
    const h = hero();
    const next = applyProposal(h, { variant: "nope", title: 123, lead: "<script>x</script>", buttonKind: "javascript" }, null) as LpSectionOf<"hero">;
    expect(next.variant).toBe("center");
    expect(next.props.title).toBe(h.props.title);
    expect(next.props.lead).toBe("<script>x</script>"); // 文字としてそのまま(画面では文字として表示され、HTML にはならない)
    expect(next.props.button.kind).toBe("booking");
  });

  it("URL のないボタンを AI が URL にしても、今の行き先のまま", () => {
    const next = applyProposal(hero(), { buttonKind: "url" }, null) as LpSectionOf<"hero">;
    expect(next.props.button.kind).toBe("booking");
  });

  it("メニュー: 表示の設定は変えられるが、載せるメニューの選択は今のまま", () => {
    const menu = { ...doc().sections[2], props: { ...doc().sections[2].props, hiddenMenuIds: [3] } } as LpSectionOf<"menu">;
    const next = applyProposal(menu, { variant: "cards", heading: "料金", lead: "", note: "税込", showDuration: true }, null) as LpSectionOf<"menu">;
    expect(next.props).toMatchObject({ heading: "料金", note: "税込", showDuration: true, hiddenMenuIds: [3] });
  });
});

describe("AI に渡すもの", () => {
  it("どの種類にも、パーツの一覧と答えの形がある", () => {
    for (const s of doc().sections) {
      expect(LP_TEXT_PARTS[s.type].length).toBeGreaterThan(0);
      const cur = currentFields(s);
      for (const p of LP_TEXT_PARTS[s.type]) expect(partField(p.path) in cur).toBe(true);
      expect(proposalSchema(s.type).safeParse({ proposals: [{ summary: "x", fields: cur }] }).success).toBe(true);
    }
  });
  it("指示文: 店名・メニュー・今の内容・直す場所・指示が入り、長すぎる指示は切る", () => {
    const p = lpAiPrompt({ section: hero(), part: "title", instruction: "あ".repeat(500), data: DATA, pageTitle: "春のキャンペーン" });
    expect(p).toContain("Rota Hair");
    expect(p).toContain("カット: 5500円");
    expect(p).toContain("キャッチコピー(title) だけ");
    expect(p).toContain('"title":"髪から、毎日を整える。"');
    expect(p).toContain("あ".repeat(300));
    expect(p).not.toContain("あ".repeat(301));
  });
});
