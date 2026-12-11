import { describe, expect, it } from "vitest";
import { DEFAULT_LP_HEADER, defaultHeaderLinks, LP_SECTION_TYPES, type LpSection, type LpSectionOf, newSection, starterDoc } from "../doc";
import { proposalSchema } from "@/lp/sections/ai-schemas";
import { applyProposal, currentFields, LP_TEXT_PARTS, lpAiPrompt, partField, textParts } from "../ai";

const ids = () => {
  let n = 0;
  return () => `s${++n}`;
};
const doc = () => {
  // 並びを固定した 5 つ(新しいページの最初の内容は変わることがあるため、starterDoc には頼らない)
  const next = ids();
  const sections = (["hero", "concept", "menu", "access", "cta"] as const).map((t) => newSection(t, next()) as LpSection);
  return { ...starterDoc(ids()), sections, header: { ...DEFAULT_LP_HEADER, links: defaultHeaderLinks(sections) } };
};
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

describe("一覧のあるセクション", () => {
  const reasons = () => newSection("reasons", "r") as LpSectionOf<"reasons">;

  it("項目の言い回しだけを変える。AI が増やした項目は使わない(数は今のまま)", () => {
    const r = reasons();
    const ans = { variant: "numbered", heading: "選ばれる 3 つの理由", lead: "", items: [{ title: "A", body: "a" }, { title: "B", body: "b" }, { title: "C", body: "c" }, { title: "D(増やした)", body: "d" }] };
    const next = applyProposal(r, ans, null) as LpSectionOf<"reasons">;
    expect(next.variant).toBe("numbered");
    expect(next.props.items).toEqual([{ title: "A", body: "a" }, { title: "B", body: "b" }, { title: "C", body: "c" }]);
  });

  it("AI の項目が足りなければ、足りない項目は今のまま", () => {
    const r = reasons();
    const next = applyProposal(r, { items: [{ title: "A", body: "a" }] }, null) as LpSectionOf<"reasons">;
    expect(next.props.items[0]).toEqual({ title: "A", body: "a" });
    expect(next.props.items.slice(1)).toEqual(r.props.items.slice(1));
  });

  it("項目 1 か所だけを指定できる", () => {
    const r = reasons();
    expect(textParts(r).map((p) => p.path)).toContain("items.2.body");
    expect(textParts(r).find((p) => p.path === "items.1.title")?.label).toBe("理由 2 の見出し");
    const next = applyProposal(r, { heading: "変えない", items: [{ title: "X", body: "X" }, { title: "新しい見出し", body: "変えない" }] }, "items.1.title") as LpSectionOf<"reasons">;
    expect(next.props.heading).toBe(r.props.heading);
    expect(next.props.items[1]).toEqual({ title: "新しい見出し", body: r.props.items[1].body });
    expect(next.props.items[0]).toEqual(r.props.items[0]);
  });

  it("ギャラリー: 説明だけを変え、写真の URL は変えない", () => {
    const g = { ...newSection("gallery", "g"), props: { heading: "h", lead: "", images: [{ src: "/site-assets/a", caption: "" }] } } as LpSectionOf<"gallery">;
    const next = applyProposal(g, { images: [{ caption: "春のボブ", src: "javascript:x" }] }, null) as LpSectionOf<"gallery">;
    expect(next.props.images).toEqual([{ src: "/site-assets/a", caption: "春のボブ", alt: "" }]);
  });

  it("お客様の声: ご感想は AI に見せず、変えない(見出しだけ)", () => {
    const v = { ...newSection("voices", "v"), props: { heading: "お客様の声", note: "n", items: [{ text: "本物の声", name: "K 様", attribute: "" }] } } as LpSectionOf<"voices">;
    expect(currentFields(v)).toEqual({ variant: "cards", heading: "お客様の声" });
    expect(textParts(v).map((p) => p.path)).toEqual(["heading"]);
    const next = applyProposal(v, { heading: "ご感想", items: [{ text: "作った声", name: "X", attribute: "" }] }, null) as LpSectionOf<"voices">;
    expect(next.props.heading).toBe("ご感想");
    expect(next.props.items).toEqual(v.props.items);
  });

  it("Instagram: ボタンの文字は props にそのまま入る(button は作らない)。並べる数は AI では変えない", () => {
    const ig = newSection("instagram", "i") as LpSectionOf<"instagram">;
    expect(textParts(ig).map((p) => p.path)).toEqual(["heading", "lead", "buttonLabel"]);
    const next = applyProposal(ig, { variant: "scroll", heading: "最新のスタイル", buttonLabel: "フォローする", showButton: false, count: 12 }, null) as LpSectionOf<"instagram">;
    expect(next.props).toEqual({ eyebrow: "", heading: "最新のスタイル", lead: "", count: 3, showButton: false, buttonLabel: "フォローする" });
    expect(next.variant).toBe("scroll");
    expect("button" in next.props).toBe(false);
    const part = applyProposal(ig, { heading: "X", buttonLabel: "見に行く" }, "buttonLabel") as LpSectionOf<"instagram">;
    expect(part.props).toMatchObject({ heading: "Instagram", buttonLabel: "見に行く" });
  });

  it("Google マップ: ボタンの文字・補足を直せる。行き先(地図の URL)は設定から入るので変わらない", () => {
    const m = newSection("map", "m") as LpSectionOf<"map">;
    expect(textParts(m).map((p) => p.path)).toEqual(["heading", "note", "directionsLabel"]);
    const next = applyProposal(m, { variant: "card", heading: "アクセス", directionsLabel: "道順を見る" }, null) as LpSectionOf<"map">;
    expect(next).toMatchObject({ variant: "card", props: { heading: "アクセス", directionsLabel: "道順を見る", showAddress: true } });
    expect(proposalSchema("map").safeParse({ proposals: [{ summary: "a", fields: currentFields(m) }] }).success).toBe(true);
  });

  it("ボタンの行き先: Instagram・地図・口コミも AI の答えの形に含める", () => {
    const h = { ...hero(), props: { ...hero().props, button: { label: "見る", kind: "instagram" as const, url: "" } } } as LpSectionOf<"hero">;
    expect(proposalSchema("hero").safeParse({ proposals: [{ summary: "a", fields: currentFields(h) }] }).success).toBe(true);
    expect((applyProposal(h, { buttonLabel: "フォローする" }, null) as LpSectionOf<"hero">).props.button).toEqual({ label: "フォローする", kind: "instagram", url: "" });
  });

  it("Google の口コミ: AI が直せるのは見出し・説明・リンクの文字だけ。並べ方・名前の表示は変えない", () => {
    const r = { ...newSection("reviews", "r"), props: { ...newSection("reviews", "r").props, showNames: false, sort: "recent" as const } } as LpSectionOf<"reviews">;
    expect(textParts(r).map((p) => p.path)).toEqual(["heading", "lead", "linkLabel"]);
    expect(currentFields(r)).toEqual({ variant: "cards", heading: "Google の口コミ", lead: "", linkLabel: "Google ですべての口コミを見る" });
    const next = applyProposal(r, { variant: "scroll", heading: "お客様の評価", linkLabel: "口コミをもっと見る", showNames: true, sort: "rating" }, null) as LpSectionOf<"reviews">;
    expect(next).toMatchObject({ variant: "scroll", props: { heading: "お客様の評価", linkLabel: "口コミをもっと見る", showNames: false, sort: "recent" } });
  });

  it("アクセス: 地図の表示も AI が切り替えられる", () => {
    const a = newSection("access", "a") as LpSectionOf<"access">;
    expect(currentFields(a)).toMatchObject({ showMap: true });
    expect((applyProposal(a, { showMap: false, variant: "map" }, null) as LpSectionOf<"access">).props.showMap).toBe(false);
  });

  it("キャンペーン: 期間・写真・プロモーションの選択は変えない", () => {
    const c = { ...newSection("campaign", "c"), props: { ...newSection("campaign", "c").props, period: "3月31日まで", image: "/site-assets/a", hiddenPromotionIds: [2] } } as LpSectionOf<"campaign">;
    const next = applyProposal(c, { title: "春のカラー 20% オフ", period: "12月31日まで", showPromotions: false }, null) as LpSectionOf<"campaign">;
    expect(next.props).toMatchObject({ title: "春のカラー 20% オフ", period: "3月31日まで", image: "/site-assets/a", hiddenPromotionIds: [2], showPromotions: true });
  });
});

describe("AI に渡すもの", () => {
  it("新しい種類も含め、どの種類にも答えの形がある", () => {
    for (const t of LP_SECTION_TYPES) {
      const s = newSection(t, "x") as LpSection;
      expect(proposalSchema(t).safeParse({ proposals: [{ summary: "x", fields: currentFields(s) }] }).success).toBe(true);
      for (const p of textParts(s)) expect(getAtPath(currentFields(s), partField(p.path))).toBeTypeOf("string");
    }
  });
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
    expect(p).toContain('"title":"ようこそ、私たちのお店へ。"');
    expect(p).toContain("あ".repeat(300));
    expect(p).not.toContain("あ".repeat(301));
  });
});

function getAtPath(o: unknown, path: string): unknown {
  return path.split(".").reduce<unknown>((x, k) => (x && typeof x === "object" ? (x as Record<string, unknown>)[k] : undefined), o);
}
