// 見本(src/lp/templates)の検査(設計 9 章。段階 8): 12 の見本が、表 A・表 C のとおりに作られ、文字数・項目数の上限に収まり、
// 正規化しても変わらず、公開ページとして描ける。サンプルの文章は数字・固有名詞を「◯」で伏せている
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { defaultProps, LP_SECTION_TYPES, LP_SECTIONS, newSection, normalizeLpDoc, normalizeProps, type LpDoc, type LpSection, variantUsesImage } from "@/lp/core/doc";
import { checkPalette } from "@/lp/core/color";
import { styledColors } from "@/lp/core/style";
import { SAMPLE_MIN_LENGTH, sampleHash, sampleLeft, stringLeaves } from "@/lp/core/sample";
import { setSectionProp } from "@/lp/core/edit";
import { FULL_DATA, EMPTY_DATA } from "@/lp/core/__tests__/fixtures";
import { LpView } from "@/lp/ui/lp-view";
import { buildPageKindDoc, buildTemplateDoc, businessKindOf, getTemplate, industryFromBusinessKind, LP_PAGE_KINDS, LP_TEMPLATES, LP_TEMPLATE_INDUSTRIES } from "..";
import pinned from "./fixtures/main-52f5746-template-docs.json";

const counter = () => {
  let n = 0;
  return () => `t${++n}`;
};
const json = <T,>(v: T): T => JSON.parse(JSON.stringify(v));

/** 表 A: 12 の見本の固定の ID・スタイル・色・余白・固定ボタン・セクションの数 */
const TABLE_A = {
  "salon-luxe": { industry: "salon", style: "minimal", color: { kind: "preset", id: "mono" }, density: "airy", fixed: "bottom", n: 10 },
  "salon-natural": { industry: "salon", style: "natural", color: { kind: "preset", id: "linen" }, density: "normal", fixed: "bottom", n: 14 },
  "salon-airy": { industry: "salon", style: "minimal", color: { kind: "preset", id: "sage" }, density: "airy", fixed: "bottom", n: 10 },
  "salon-pop": { industry: "salon", style: "pop", color: { kind: "brand", hex: "#e0457b" }, density: "normal", fixed: "side", n: 13 },
  "sign-local": { industry: "sign", style: "pop", color: { kind: "brand", hex: "#17807e" }, density: "normal", fixed: "auto", n: 15 },
  "sign-catalog": { industry: "sign", style: "bold", color: { kind: "preset", id: "steel" }, density: "tight", fixed: "header", n: 14 },
  "sign-brand": { industry: "sign", style: "minimal", color: { kind: "preset", id: "navy" }, density: "airy", fixed: "header", n: 12 },
  "sign-sales": { industry: "sign", style: "bold", color: { kind: "brand", hex: "#d9560b" }, density: "tight", fixed: "auto", n: 14 },
  "restaurant-wa": { industry: "restaurant", style: "classic", color: { kind: "preset", id: "washi" }, density: "airy", fixed: "side", n: 12 },
  "restaurant-greige": { industry: "restaurant", style: "natural", color: { kind: "brand", hex: "#8a7560" }, density: "normal", fixed: "bottom", n: 11 },
  "restaurant-mono": { industry: "restaurant", style: "minimal", color: { kind: "preset", id: "mono" }, density: "airy", fixed: "header", n: 8 },
  "restaurant-street": { industry: "restaurant", style: "pop", color: { kind: "preset", id: "cream" }, density: "normal", fixed: "bottom", n: 12 },
} as const;
const ID_LIST = Object.keys(TABLE_A);

/**
 * 表 C: セクションの並び(type:variant)。表の people:card は、画面にある案の ID の people:cards と読む。
 * 写真が無いと空の枠・大きな空きになる案は、同じ種類の近い案に替えた(替えた箇所は REPLACED。README の表と同じ):
 *   hero:split → hero:center / concept:photo → concept:center / price:photo → price:columns
 */
const TABLE_C: Record<string, string> = {
  "salon-luxe": "hero:center concept:side price:list people:feature gallery:scroll flow:vertical faq:accordion notes:box info:table contact:buttons",
  "salon-natural": "hero:center stats:row concept:center price:columns reasons:cards people:cards gallery:grid flow:horizontal voices:cards faq:accordion notes:cards news:list info:panel contact:cards",
  "salon-airy": "hero:center stats:band concept:side price:columns gallery:scroll people:list flow:vertical faq:list info:columns contact:split",
  "salon-pop": "hero:center concept:center stats:band reasons:numbered price:columns gallery:grid people:cards flow:photo voices:bubbles faq:accordion news:cards info:panel contact:cards",
  "sign-local": "hero:center stats:row reasons:numbered works:grid service:cards price:list flow:vertical clients:names faq:accordion area:tags map:wide voices:cards info:table news:list contact:cards",
  "sign-catalog": "hero:center stats:band reasons:cards works:table service:list price:columns flow:horizontal clients:kinds faq:list area:list map:split info:columns news:list contact:cards",
  "sign-brand": "hero:center stats:row works:grid reasons:split service:photo price:list flow:horizontal clients:logos faq:accordion area:tiers info:table contact:split",
  "sign-sales": "hero:center stats:band works:compare reasons:numbered service:cards price:list flow:vertical clients:logos voices:cards faq:accordion area:tiers map:wide info:table contact:buttons",
  "restaurant-wa": "hero:center concept:side stats:row reasons:numbered price:columns people:feature timeline:vertical gallery:grid faq:list news:list info:columns contact:cards",
  "restaurant-greige": "hero:center concept:center reasons:cards price:list gallery:grid people:cards voices:cards faq:accordion news:list info:panel contact:buttons",
  "restaurant-mono": "hero:center concept:side price:list gallery:scroll people:feature news:list info:table contact:buttons",
  "restaurant-street": "hero:center concept:center stats:band reasons:numbered price:columns gallery:grid people:cards voices:bubbles news:cards faq:accordion info:panel contact:cards",
};
/** 写真が無いときも、頭文字の面・番号の面・帯などで成り立つ案(画面の出し方を、本物の Chromium で確かめた)。ここに無い、写真を使う案は使わない */
const FACE_ALL_VARIANTS = ["people", "works", "timeline"];
const FACE_WHEN_NO_PHOTO = ["hero:center", "people:*", "works:*", "timeline:*", "service:photo", "flow:photo", "contact:split"];
const FIXED = { bottom: "bottom", side: "side", auto: "bottom", header: "none" } as const;

describe("見本の見た目(表 A)", () => {
  it.each(LP_TEMPLATES)("$id: 新方式のページ(スタイル・色・余白・スタイルの書体)で作られ、固定ボタンは表 A のとおり", (t) => {
    const a = TABLE_A[t.id as keyof typeof TABLE_A];
    expect(t.design).toMatchObject({ style: a.style, color: a.color, density: a.density, fixedCta: a.fixed });
    const doc = buildTemplateDoc(t, counter());
    expect(doc.theme).toMatchObject({ style: a.style, color: a.color, density: a.density, font: "style" });
    expect(doc.fixedCta.mode).toBe(FIXED[a.fixed]);
    // auto = 下の帯 + ヘッダーのボタン / header = 固定せず、ヘッダーのボタンだけ(どちらもヘッダーのボタンは出す)
    expect(doc.header.showButton).toBe(true);
    if (a.fixed === "header") expect(doc.fixedCta.mode).toBe("none");
  });

  it("⑤ 12 の初期の色は、色の検査(checkPalette。読める強調色・文字との差)を通る", () => {
    for (const t of LP_TEMPLATES) expect(checkPalette(styledColors(t.design.style, t.design.color)), t.id).toEqual([]);
  });
});

describe("見本の一覧", () => {
  it("① ID は固定の 12(templates-12.json と同じ)・業種ごとに表の順・重ならない", () => {
    expect(LP_TEMPLATES.map((t) => t.id)).toEqual(ID_LIST);
    expect(new Set(LP_TEMPLATES.map((t) => t.id)).size).toBe(12);
    expect(LP_TEMPLATES.map((t) => t.industry)).toEqual(ID_LIST.map((id) => TABLE_A[id as keyof typeof TABLE_A].industry));
    expect(getTemplate("salon-pop")?.label).toBe("ポップ");
    expect(getTemplate("sign-local")?.industry).toBe("sign");
    expect(getTemplate("nothing")).toBeNull();
    expect(getTemplate(null)).toBeNull();
  });

  it("業種は 3 つ(サロン・看板屋・飲食)で、見本の業種に存在する。看板屋の「業種」の文字は看板・サイン製作", () => {
    const ind = new Set(LP_TEMPLATE_INDUSTRIES.map((i) => i.id));
    expect([...ind]).toEqual(["salon", "sign", "restaurant"]);
    for (const t of LP_TEMPLATES) expect(ind.has(t.industry)).toBe(true);
    for (const i of ind) expect(LP_TEMPLATES.filter((t) => t.industry === i)).toHaveLength(4);
    expect(LP_TEMPLATE_INDUSTRIES.find((i) => i.id === "sign")?.label).toBe("看板屋");
    expect(businessKindOf("salon")).toBe("美容室・サロン");
    expect(businessKindOf("sign")).toBe("看板・サイン製作");
    expect(businessKindOf("restaurant")).toBe("飲食店");
  });

  it("業種の文字から絞り込みの初期値を決める(看板・サイン・屋外広告は看板屋)", () => {
    expect(industryFromBusinessKind("美容室・サロン")).toBe("salon");
    expect(industryFromBusinessKind("飲食店")).toBe("restaurant");
    expect(industryFromBusinessKind("カフェ")).toBe("restaurant");
    for (const k of ["看板・サイン製作", "看板製作", "看板屋", "サイン工房", "屋外広告", "広告美術"]) expect(industryFromBusinessKind(k), k).toBe("sign");
    expect(industryFromBusinessKind("工務店")).toBeNull();
    expect(industryFromBusinessKind("")).toBeNull();
  });

  it("② セクションの並びは表 C のとおり(写真が無いと成り立たない案だけ、近い案に替えてある)", () => {
    for (const t of LP_TEMPLATES) {
      expect(t.sections.map((s) => `${s.type}:${s.variant}`).join(" "), t.id).toBe(TABLE_C[t.id]);
      expect(t.sections.length, t.id).toBe(TABLE_A[t.id as keyof typeof TABLE_A].n);
    }
  });

  it("⑦ 同じ業種の 4 つは見分けがつく(スタイル・色・余白・固定ボタン・最初の 4 つのセクションの組が重ならない)", () => {
    for (const ind of ["salon", "sign", "restaurant"]) {
      const sig = LP_TEMPLATES.filter((t) => t.industry === ind).map((t) => JSON.stringify([t.design, t.sections.slice(0, 4).map((s) => `${s.type}:${s.variant}`)]));
      expect(new Set(sig).size, ind).toBe(4);
      // 見た目のうち、スタイル・色の組も 4 つとも違う
      const look = LP_TEMPLATES.filter((t) => t.industry === ind).map((t) => JSON.stringify([t.design.style, t.design.color]));
      expect(new Set(look).size, ind).toBe(4);
    }
  });

  it("④ 看板屋の 4 つは、施工事例(works)・サービス(service)・対応エリア(area)を持ち、事例は 2 つの軸(業種・看板の種類)で絞り込める", () => {
    for (const t of LP_TEMPLATES.filter((x) => x.industry === "sign")) {
      const types = t.sections.map((s) => s.type);
      for (const need of ["works", "service", "area"]) expect(types, `${t.id} に ${need}`).toContain(need);
      const works = t.sections.find((s) => s.type === "works")!.props as { axisLabels: string[]; items: { tagA: string; tagB: string }[] };
      expect(works.axisLabels).toEqual(["業種", "看板の種類"]);
      expect(works.items.length, t.id).toBeGreaterThanOrEqual(5);
      // 絞り込みが効いて見える: どちらの軸にも、3 つ以上の別々の札がある
      expect(new Set(works.items.map((i) => i.tagA)).size, `${t.id} 業種`).toBeGreaterThanOrEqual(3);
      expect(new Set(works.items.map((i) => i.tagB)).size, `${t.id} 看板の種類`).toBeGreaterThanOrEqual(3);
      for (const i of works.items) expect(`${i.tagA}${i.tagB}`, t.id).not.toMatch(/[0-9０-９]/);
    }
  });

  it("メニューの札: 「人気」は 12 見本のどこにも無く、札を付けていた 7 見本は「おすすめ」に替え(もともと「おすすめ」の restaurant-wa と合わせて 8 見本。「人気」は順位・売れ行きの言い切りになるため)", () => {
    const tagsOf = (t: (typeof LP_TEMPLATES)[number]) => t.sections.flatMap((s) => stringLeaves(s.props).filter((l) => /(^|\.)tag$/.test(l.path)).map((l) => l.value));
    for (const t of LP_TEMPLATES) expect(tagsOf(t).filter((v) => v.includes("人気")), `${t.id}: 札の「人気」`).toEqual([]);
    const withTag = LP_TEMPLATES.filter((t) => tagsOf(t).includes("おすすめ")).map((t) => t.id).sort();
    expect(withTag).toEqual(["restaurant-greige", "restaurant-mono", "restaurant-street", "restaurant-wa", "salon-airy", "salon-natural", "salon-pop", "sign-sales"]);
    // 札の長さは今までと同じ決まり(どの札も 6 字まで)に収まる
    for (const t of LP_TEMPLATES) for (const v of tagsOf(t)) expect(v.length, `${t.id}: ${v}`).toBeLessThanOrEqual(6);
  });
});

describe.each(LP_TEMPLATES)("見本 $id", (t) => {
  it("カードの表示(名前 8 字・説明 30 字・タグ 3 つ × 6 字。表 B)に収まり、「おしゃれ」「高級」と言わない", () => {
    expect(t.label.length).toBeGreaterThan(0);
    expect(t.label.length).toBeLessThanOrEqual(8);
    expect(t.summary.length).toBeLessThanOrEqual(30);
    expect(t.tags.length).toBeGreaterThan(0);
    expect(t.tags.length).toBeLessThanOrEqual(3);
    for (const tag of t.tags) expect(tag.length).toBeLessThanOrEqual(6);
    expect(`${t.label}${t.summary}${t.tags.join("")}`).not.toMatch(/おしゃれ|オシャレ|高級/);
  });

  it("いまあるセクションの種類とデザイン案だけで作られている", () => {
    expect(t.sections.length).toBeGreaterThan(0);
    for (const s of t.sections) {
      expect(LP_SECTION_TYPES).toContain(s.type);
      expect(LP_SECTIONS[s.type].variants.map((v) => v.id)).toContain(s.variant);
    }
  });

  it("文字数・項目数の上限に収まる(正規化で 1 文字も切られず、知らない欄も無い)", () => {
    for (const s of t.sections) {
      const merged = { ...defaultProps(s.type), ...s.props };
      expect(Object.keys(s.props).every((k) => k in defaultProps(s.type)), `${s.type} の知らない欄`).toBe(true);
      expect(normalizeProps(s.type, merged), `${s.type}:${s.variant}`).toEqual(merged);
    }
  });

  it("作ったページは、正規化しても変わらない", () => {
    const doc = buildTemplateDoc(t, counter());
    expect(normalizeLpDoc(json(doc))).toEqual(json(doc));
    expect(doc.sections.map((s) => [s.type, s.variant])).toEqual(t.sections.map((s) => [s.type, s.variant]));
    expect(doc.sections.every((s) => !s.hidden)).toBe(true);
    expect(doc.theme).toMatchObject({ style: t.design.style, color: t.design.color, density: t.design.density, font: "style" });
    expect(doc.fixedCta.mode).toBe(FIXED[t.design.fixedCta]);
    expect(doc.header.showButton).toBe(true);
    expect(doc.meta).toEqual({ title: "", description: "" });
    expect(doc.sample?.template).toBe(t.id);
  });

  it("セクションの ID は新しく振られ、ヘッダーのリンクはその ID を指す", () => {
    const a = buildTemplateDoc(t);
    const b = buildTemplateDoc(t);
    const ids = a.sections.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.some((id) => b.sections.map((s) => s.id).includes(id))).toBe(false);
    for (const l of a.header.links) expect(ids).toContain(l.sectionId);
    expect(a.header.links.length).toBeGreaterThan(2);
    // 写真が無いと出ないギャラリーへのリンクは作らない(押しても動かないため)
    expect(a.header.links.map((l) => a.sections.find((s) => s.id === l.sectionId)?.type)).not.toContain("gallery");
  });

  it("指紋は、書き換えてほしい長めの文章だけ(短い見出し・ラベル・英字の小見出しは数えない)", () => {
    const doc = buildTemplateDoc(t, counter());
    const hashes = Object.keys(doc.sample?.hashes ?? {});
    expect(hashes.length).toBeGreaterThan(5);
    expect(hashes.some((k) => k.endsWith(".eyebrow"))).toBe(false);
    for (const k of hashes) {
      const [id, ...rest] = k.split(".");
      const s = doc.sections.find((x) => x.id === id)!;
      const v = stringLeaves(s.props).find((l) => l.path === rest.join("."))!.value;
      expect(v.length).toBeGreaterThanOrEqual(SAMPLE_MIN_LENGTH);
      expect(v).not.toContain("◯");
    }
    // 数えない短い文章は、そのままでも 0 のまま(見出しだけが残っていても警告しない)
    const left = sampleLeft(doc).items.map((i) => doc.sections.find((x) => x.id === i.sectionId)!.type + "." + i.path);
    expect(left).not.toContain("faq.heading");
    expect(left).not.toContain("gallery.heading");
  });

  it("写真なしで成り立つデザイン案だけを使う(写真が無いと空の枠・大きな空きになる案は、近い案に替えてある)", () => {
    for (const s of t.sections) {
      const key = `${s.type}:${s.variant}`;
      if (variantUsesImage(s.type, s.variant)) expect(FACE_WHEN_NO_PHOTO, `${t.id} ${key}`).toContain(key.replace(/:.*/, (m) => (FACE_ALL_VARIANTS.includes(s.type) ? ":*" : m)));
    }
  });

  it("使えない種類を渡すと、その種類は飛ばす", () => {
    const doc = buildTemplateDoc(t, counter(), ["hero", "faq"]);
    expect(doc.sections.every((s) => s.type === "hero" || s.type === "faq")).toBe(true);
    expect(doc.sample?.template).toBe(t.id);
  });

  it("サンプルの文章に、数字がそのまま入っていない(◯ で伏せるか「例:」にする)。写真は入れない", () => {
    const doc = buildTemplateDoc(t, counter());
    for (const s of doc.sections) {
      for (const { path, value } of stringLeaves(s.props)) {
        if (/^(?:ref|.*\.ref|.*\.kind|.*\.url|.*\.date)$/.test(path)) continue;
        expect(value, `${s.type}.${path}`).not.toMatch(/[0-9０-９]/);
      }
      expect(JSON.stringify(s.props)).not.toMatch(/"https?:/);
    }
    // 見本のお店の情報は例(◯ のかわりの 0)
    expect(t.sampleShop.phone).toBe("03-0000-0000");
  });

  it("価格・営業時間・人数など、数字が出る欄には ◯ がある", () => {
    const doc = buildTemplateDoc(t, counter());
    for (const s of doc.sections.filter((x) => x.type === "price")) {
      const rows = (s.props as { categories: { rows: { price: string }[] }[] }).categories.flatMap((c) => c.rows);
      expect(rows.length).toBeGreaterThan(0);
      for (const r of rows) expect(r.price).toContain("◯");
    }
  });

  it("お店の人向けの指示文(「書き換えてください」「例文です」など)が入っていない。案内は編集画面の帯・印・公開時の確認だけ", () => {
    const doc = buildTemplateDoc(t, counter());
    for (const s of doc.sections) {
      for (const { path, value } of stringLeaves(s.props)) {
        // お客様へのお願い(「ご連絡ください」など)は文面の一部。お店の人への指示だけを探す
        expect(value, `${s.type}.${path}`).not.toMatch(/書き換え|差し替え|入れ替え|置き換え|例文です|ご自身の|※/);
      }
    }
  });

  it("人・スタッフの丸(写真なしのとき名前の頭文字)が、人ごとに変わる", () => {
    const doc = buildTemplateDoc(t, counter());
    for (const s of doc.sections.filter((x) => x.type === "people")) {
      const items = (s.props as { items: { name: string; photo: string | null }[] }).items;
      const initials = items.map((i) => i.name.trim().slice(0, 1));
      // 「一覧」は丸を出さない(頭文字は見えない)
      if (s.variant !== "list") expect(new Set(initials).size, `${t.id}: ${initials.join("")}`).toBe(initials.length);
    }
  });

  it("文章がじゅうぶんにある(ほぼ空のページに見えない)", () => {
    const doc = buildTemplateDoc(t, counter());
    const chars = doc.sections.reduce((n, s) => n + stringLeaves(s.props).reduce((m, l) => m + l.value.length, 0), 0);
    expect(chars).toBeGreaterThan(700);
    expect(sampleLeft(doc).total).toBeGreaterThan(10);
  });

  it("公開ページとして描ける(お店の情報があっても空でも)。写真なしでも文章が出る", () => {
    const doc = buildTemplateDoc(t, counter());
    for (const data of [FULL_DATA, EMPTY_DATA]) {
      const html = renderToStaticMarkup(createElement(LpView, { doc, data }));
      expect(html.length).toBeGreaterThan(5000);
      expect(html).not.toContain("undefined");
      expect(html).not.toContain("[object Object]");
      // 見出しのあるセクションは、その見出しが出る(写真が無いと何も出ないギャラリー、地図の設定が要る地図、連絡手段の設定が要る予約・問い合わせは除く)
      for (const s of doc.sections) {
        const heading = (s.props as { heading?: string }).heading;
        if (heading && s.type !== "gallery" && s.type !== "contact" && s.type !== "map") expect(html, `${s.type} が描かれていない`).toContain(heading);
      }
    }
    // サンプルの印は、公開ページの HTML に出さない
    const html = renderToStaticMarkup(createElement(LpView, { doc, data: FULL_DATA }));
    expect(html).not.toContain("サンプルです");
    expect(html).not.toContain("data-lp-sample");
  });

  it("作った直後は、サンプルの文章が残っていると数え、書き換えると減る", () => {
    const doc = buildTemplateDoc(t, counter());
    const before = sampleLeft(doc);
    expect(before.total).toBeGreaterThan(0);
    const first = before.items[0];
    const edited = setSectionProp(doc, first.sectionId, first.path, "書き換えた文章です。お店の内容です。") as LpDoc;
    expect(sampleLeft(edited).total).toBe(before.total - 1);
  });

  it("文章を全部書き換えると 0 になる", () => {
    let doc = buildTemplateDoc(t, counter());
    for (let guard = 0; guard < 400 && sampleLeft(doc).total > 0; guard++) {
      const it = sampleLeft(doc).items[0];
      doc = setSectionProp(doc, it.sectionId, it.path, "書き換え済みの文章です") as LpDoc;
    }
    expect(sampleLeft(doc).total).toBe(0);
  });
});

// P8 レビュー(Code reviewer 必須 3・Designer M4): 無料・税込・支払い方法・予約の条件などは、お店ごとに違う事実。
// 見本のまま公開されても約束に見えないよう、これらの言葉を含む文章は「例:」で始める(数字だけを ◯ にしても、条件の言い切りは残るため)。
// 席料・サービス料・お通し・別途・含みます などの料金の条件の言葉も同じ(Code reviewer 再レビュー: 「コースには席料を含みます。」を足しても通っていた)
const CONDITION_WORDS = /無料|税込|税別|完全予約|予約制|現金|クレジット|カード|振込|請求書払い|駐車場|禁煙|喫煙|分煙|団体|貸切|キャンセル料|返金|割引|送料|席料|サービス料|チャージ|お通し|別途|含みます|含まれ|追加料金|有料/;
// 一覧の行の見出し(「お支払い」「駐車場」など)は、項目名であって言い切りではない
const LABEL_PATH = /(^|\.)(rows|groups|methods)\.\d+\.label$/;

describe("見本の文章: 条件の言い切り・表記", () => {
  it.each(LP_TEMPLATES.map((t) => [t.id, t] as const))("%s: 無料・税込・支払い・予約などの条件を含む文章は「例:」で始まる", (_id, t) => {
    const bad: string[] = [];
    for (const s of t.sections) {
      for (const { path, value } of stringLeaves(s.props)) {
        if (LABEL_PATH.test(path) || /(^|\.)q$/.test(path)) continue; // 質問の文(よくある質問の q)も言い切りではない
        if (CONDITION_WORDS.test(value) && !value.trim().startsWith("例:")) bad.push(`${s.type}.${path}: ${value}`);
      }
    }
    expect(bad).toEqual([]);
  });

  it("条件の言葉の一覧は、席料・サービス料・チャージ・お通し・別途・含みます を拾う(料金の条件の文を足すと、検査が落ちる)", () => {
    for (const w of ["コースには席料を含みます。", "サービス料は別途いただきます。", "チャージは◯◯◯円です。", "お通しがつきます。", "ドリンクは別途です。"]) expect(CONDITION_WORDS.test(w)).toBe(true);
    // 実際の見本に差し込んで、検査が落ちることも確かめる(price の lead に足す)
    const t = LP_TEMPLATES.find((x) => x.id === "restaurant-wa")!;
    const price = t.sections.find((s) => s.type === "price")!;
    const lead = (price.props as { lead: string }).lead;
    const hits = [`コースには席料を含みます。`].filter((v) => CONDITION_WORDS.test(`${lead}${v}`) && !`${lead}${v}`.trim().startsWith("例:"));
    expect(hits.length).toBe(1);
  });

  // P8 レビュー(Code reviewer 再レビュー 必須 1・Designer N1): 飲食の見本のメニュー(料理名・お酒・コースなど)は、お店ごとに違う中身。
  // 見本のまま公開されても、本物のメニューに見えないよう、どの区分も「区分の注記が「例:」で始まる」か「どの行の名前にも ◯ がある」のどちらかを満たす
  const MENU_TEMPLATE_IDS = ["restaurant-wa", "restaurant-greige", "restaurant-mono", "restaurant-street"];
  type MenuCategory = { name: string; note: string; rows: { name: string }[] };
  const menuCategoryBad = (cats: MenuCategory[]) =>
    cats.filter((c) => !(c.note.trim().startsWith("例:") || (c.rows.length > 0 && c.rows.every((r) => r.name.includes("◯"))))).map((c) => c.name);
  const menuCategories = (id: string) => {
    const t = LP_TEMPLATES.find((x) => x.id === id)!;
    const price = t.sections.filter((s) => s.type === "price");
    expect(price.length).toBeGreaterThan(0);
    return price.flatMap((s) => (s.props as unknown as { categories: MenuCategory[] }).categories);
  };

  it.each(MENU_TEMPLATE_IDS.map((id) => [id] as const))("%s: メニューの区分は、注記が「例:」で始まる か、どの行の名前にも ◯ がある", (id) => {
    const cats = menuCategories(id);
    expect(cats.length).toBeGreaterThan(0);
    expect(menuCategoryBad(cats)).toEqual([]);
  });

  it("メニューの区分の検査: 注記を空にすると落ちる(◯ のない行がある区分)", () => {
    // 4 つの飲食の見本の、◯ だけでは満たせない区分(注記が「例:」であることで満たしている区分)の数を数え、注記を空にすると、その区分が見つかる
    let relying = 0;
    for (const id of MENU_TEMPLATE_IDS) {
      const cats = menuCategories(id);
      for (const c of cats) {
        if (c.rows.every((r) => r.name.includes("◯"))) continue;
        relying++;
        const blanked = cats.map((x) => (x === c ? { ...x, note: "" } : x));
        expect(menuCategoryBad(blanked)).toEqual([c.name]);
      }
    }
    expect(relying).toBe(10);
  });

  it.each(LP_TEMPLATES.map((t) => [t.id, t] as const))("%s: 料金の「税込・税別」の言い切り(taxLabel)は使わない(none)", (_id, t) => {
    for (const s of t.sections) if (s.type === "price") expect((s.props as { taxLabel?: string }).taxLabel ?? "none").toBe("none");
  });

  it.each(LP_TEMPLATES.map((t) => [t.id, t] as const))("%s: 日本語の文に半角の「!」を使わない・「お見積り」と「見積もり」を混ぜない", (_id, t) => {
    const all = t.sections.flatMap((s) => stringLeaves(s.props).map((l) => l.value));
    expect(all.filter((v) => /[ぁ-んァ-ヶ一-龠]!/.test(v))).toEqual([]);
    expect(all.filter((v) => v.includes("お見積り"))).toEqual([]);
  });
});

describe("縮小表示・大きく見る用のお店のデータ", () => {
  it("店名が空なら、例のお店の情報と予約ありで描く(実在しない値)", async () => {
    const { previewData } = await import("..");
    const t = LP_TEMPLATES[0];
    const r = previewData(EMPTY_DATA, t);
    expect(r.usingExample).toBe(true);
    expect(r.data.shop).toMatchObject({ name: t.sampleShop.name, phone: "03-0000-0000" });
    expect(r.data.booking.enabled).toBe(true);
    expect(r.data.menus).toEqual(EMPTY_DATA.menus);
  });
  it("店名が入っていれば、本物の情報のまま", async () => {
    const { previewData } = await import("..");
    const r = previewData(FULL_DATA, LP_TEMPLATES[1]);
    expect(r.usingExample).toBe(false);
    expect(r.data).toBe(FULL_DATA);
  });
});

/**
 * 見本の文章: お店の事実かもしれない言い切りを、「◯◯」に直した(まとめの直し C の C1)。
 * 産地・仕入れ / 効果・安全 / 資格・受賞・認定 / 年数・実績 / 約束(速さ・自社・担当)の言い切りは、お店によっては本当ではない。
 * 雰囲気・一般的な説明(「ゆっくり過ごせる」「ていねいに」など)は、このまま。
 */
const FACT_WORDS = [
  // 産地・仕入れ
  "農家", "産直", "国産", "地場産", "朝採れ", "無農薬", "有機", "オーガニック",
  // 効果・安全
  "頭皮にやさしい", "髪にやさしい", "低刺激", "植物由来", "無添加", "ノンシリコン", "負担の少ない", "耐久性のある", "安全に長く",
  // 資格・受賞・認定
  "受賞", "認定", "認証", "有資格", "ミシュラン", "ランキング", "日本一", "唯一",
  // 年数・実績
  "創業[^か]", "老舗", "周年", "[0-9０-９]+ ?年(以上|の実績|続い)",
  // 約束・体制
  "最短でお", "すぐにお(届け|出し|ご案内)", "すぐ駆けつけ", "駆けつけ", "ずっとご一緒", "自社(工場|で|の|と)", "地元の職人", "近くの職人", "近くの農家", "手ごねの", "はじめての方が多く", "お客様も多く",
  // 約束・効き目(F3: 承る・一括・書面・契約・頭のこり・炭火など、お店によっては本当ではない言い切り)
  "承ります", "お引き受け", "お渡しします", "契約", "抑えた", "頭のこり", "さらりと", "炭火", "塩と香草だけ", "お一人ずつ", "体制を整え", "電気工事", "球切れ",
];
const FACT_RE = new RegExp(FACT_WORDS.join("|"));

/** 直した文: [見本の ID, 前の文, 今の文]。前の文は「◯」なしの言い切り・今の文は「◯」入り(見本の文として数える) */
const FACT_FIXED: readonly (readonly [string, string, string])[] = [
  ["restaurant-greige", "素材はなるべく近くの農家さんから。", "素材はなるべく ◯◯ から。"],
  ["restaurant-greige", "野菜や卵は、近くの農家さんから届くものを中心に使っています。", "野菜や卵は、◯◯ から届くものを中心に使っています。"],
  ["restaurant-greige", "ソースも、スープも、デザートも、店で毎日仕込んでいます。", "ソースも、スープも、◯◯ も、店で毎日仕込んでいます。"],
  ["restaurant-greige", "カウンターもあり、ひとりのお客様も多くいらっしゃいます。", "カウンターが ◯ 席あり、ひとりのお客様も気軽にお過ごしいただけます。"],
  ["restaurant-greige", "手ごねの肉を、じっくり焼き上げました。", "◯◯ の肉を、じっくり焼き上げました。"],
  ["restaurant-greige", "プリンと焼き菓子を、毎朝焼いています。", "◯◯ を、ていねいに焼いています。"],
  ["restaurant-wa", "仕入れは、その日の朝に決めます。だしは毎日ひき、味つけは控えめに。", "仕入れは、◯◯ に決めます。だしは ◯◯ からひき、味つけは控えめに。"],
  ["restaurant-wa", "その季節、その土地でいちばんおいしい食材を選びます。", "その季節に合う食材を、◯◯ から選びます。"],
  ["restaurant-wa", "昆布とかつお節から、毎日ひいています。味の土台となるものだから、手を抜きません。", "◯◯ と ◯◯ から、だしをひいています。味の土台となるものだから、大切にしています。"],
  ["restaurant-wa", "小さなカウンターの店として始まりました。", "◯◯ の店として始まりました。"],
  ["restaurant-wa", "ご家族のお祝いや会食のため、落ち着いた個室を設けました。", "ご家族のお祝いや会食のため、◯◯ を設けました。"],
  ["restaurant-street", "ビール、ハイボール、サワー、日本酒まで、そろえています。", "ビール、ハイボール、サワー、日本酒まで、◯◯ 種類以上そろえています。"],
  ["restaurant-street", "名物の唐揚げは、いつも私が揚げています。", "名物の ◯◯ は、いつも私が担当しています。"],
  ["salon-luxe", "少人数で、ていねいにお迎えします。", "◯ 名のスタッフで、ていねいにお迎えします。"],
  ["salon-natural", "頭皮にやさしい植物由来の染料で、自然なつやを出します。", "◯◯ 由来の染料で、自然なつやを出します。"],
  ["salon-natural", "髪と頭皮の状態を見ながら、負担の少ない方法をお選びします。", "◯◯ の薬剤を使い、髪と頭皮の状態を見ながら方法をお選びします。"],
  ["salon-natural", "はい。はじめての方が多く、お話をうかがってから進めますのでご安心ください。", "はい。お話をうかがってから進めますので、はじめての方もご安心ください。"],
  ["salon-pop", "髪の状態を見て、色を入れる順番や薬剤をひとつずつ選びます。", "髪の状態を見て、色を入れる順番や薬剤をひとつずつ選びます。◯◯ で、ダメージを抑えます。"],
  ["salon-pop", "色持ちとつやを助けます。", "◯◯ を使い、色持ちとつやを助けます。"],
  ["sign-brand", "自社と提携の工房で、素材の質感まで丁寧に仕上げます。", "◯◯ の工房で、素材の質感まで丁寧に仕上げます。"],
  ["sign-catalog", "切り文字、シート、電飾、塗装まで自社の工場で製作します。", "切り文字、シート、電飾、塗装まで ◯◯ で製作します。"],
  ["sign-catalog", "耐久性のあるフィルムを使います。", "◯◯ の、耐久性のあるフィルムを使います。"],
  ["sign-catalog", "安全に長くお使いいただけます。", "◯◯ の点検で、安全に長くお使いいただけます。"],
  ["sign-catalog", "自社工場で製作し、現地で施工します。", "◯◯ で製作し、現地で施工します。"],
  ["sign-catalog", "さまざまな業種のお客様にご利用いただいています。", "◯◯ など、さまざまな業種のお客様にご利用いただいています。"],
  ["sign-local", "お店の看板から会社のサインまで、デザインから取り付けまで自社で一貫して手がけます。", "お店の看板から会社のサインまで、デザインから取り付けまで、◯◯ が一貫して手がけます。"],
  ["sign-local", "地域で続けてきた実績を、数字でご紹介します。", "◯◯ で続けてきた実績を、数字でご紹介します。"],
  ["sign-local", "デザイン、製作、取り付けまでをひとつの窓口で行います。", "デザイン、製作、取り付けまでを、◯◯ がひとつの窓口で行います。"],
  ["sign-local", "近くの職人が状況を見てご案内します。", "◯◯ 以内を目安に、状況を見てご案内します。"],
  ["sign-local", "ご相談から取り付けまで、担当がずっとご一緒します。", "ご相談から取り付けまで、◯◯ がご一緒します。"],
  ["sign-local", "製作から取り付けまでを、自社の職人が行います。", "製作から取り付けまでを、◯◯ の職人が行います。"],
  ["sign-local", "地域のお店や会社から、ご依頼をいただいています。", "◯◯ のお店や会社から、ご依頼をいただいています。"],
  ["sign-sales", "看板の見積もり、最短でお届けします。", "看板の見積もり、◯◯ 以内にお届けします。"],
  ["sign-sales", "概算をすぐにお出しします。", "概算を ◯◯ 以内にお出しします。"],
  ["sign-sales", "日程を、最初にお伝えします。", "日程を、◯◯ までにお伝えします。"],
  ["sign-sales", "窓、シャッター、車両に、短い日数で施工します。", "窓、シャッター、車両に、◯日ほどで施工します。"],
  ["sign-sales", "ご注文後、すぐに製作して取り付けます。", "ご注文後、◯日ほどで製作して取り付けます。"],
  ["sign-sales", "写真と寸法があれば、すぐにご案内できます。", "写真と寸法があれば、◯◯ 以内にご案内できます。"],
  // 1 回目の確認の直し(F3)
  ["sign-catalog", "法人のお客様のサイン計画を一括でお引き受けします。", "◯◯ のサイン計画を一括でお引き受けします。"],
  ["sign-catalog", "サイズ・素材・設置方法・費用を、見積書と仕様書にまとめてお渡しします。", "サイズ・素材・設置方法・費用を、◯◯ にまとめてお渡しします。"],
  ["sign-catalog", "店舗や事務所が複数あるお客様には、デザインの統一と設置スケジュールを一括でお引き受けします。", "◯ 拠点以上のお客様には、デザインの統一と設置スケジュールを一括でお引き受けします。"],
  ["sign-catalog", "設置後の点検や、電飾の球切れ・汚れの対応も承ります。長くお使いいただくための体制を整えています。", "設置後の点検や、◯◯ の対応も承ります。"],
  ["sign-catalog", "内照式や LED の電飾サイン。電気工事も含めて、一括でお引き受けします。", "内照式や LED の電飾サイン。電気工事も含めて、◯◯ でお引き受けします。"],
  ["sign-catalog", "はい。見積もりと一緒に、寸法や素材を記した図面をお渡しします。", "例: はい。見積もりと一緒に、寸法や素材を記した図面をお渡しします。"],
  ["sign-catalog", "できます。デザインの統一、納期の調整、設置のスケジュールを一括でお引き受けします。", "例: できます。デザインの統一、納期の調整、設置のスケジュールを一括でお引き受けします。"],
  ["sign-catalog", "営業中の施設など、時間に制約がある場合は、夜間や休日の施工も相談できます。", "例: 営業中の施設など、時間に制約がある場合は、夜間や休日の施工も相談できます。"],
  ["sign-catalog", "定期点検の契約も承ります。内容と費用は、状況に合わせてご案内します。", "例: 定期点検の契約も承ります。内容と費用は、状況に合わせてご案内します。"],
  ["sign-local", "はい。撤去と処分も、新しい看板の取り付けと一緒に承ります。", "例: はい。撤去と処分も、新しい看板の取り付けと一緒に承ります。"],
  ["sign-brand", "はい。デザインと図面のみのご依頼も承ります。製作や施工は別の会社に依頼されても構いません。", "例: はい。デザインと図面のみのご依頼も承ります。製作や施工は別の会社に依頼されても構いません。"],
  ["sign-sales", "足場や電気工事など、別にかかる費用は、見積書の段階で分けて記載します。", "◯◯ など、別にかかる費用は、見積書の段階で分けて記載します。"],
  ["salon-luxe", "ご予約は、お一人ずつ。", "ご予約は、◯◯ でお受けします。"],
  ["salon-airy", "赤みを抑えた、くすみのある色合いに。", "◯◯ 系の、くすみのある色合いに。"],
  ["salon-airy", "さらりとした手ざわりに整えます。", "◯◯ を使い、手ざわりを整えます。"],
  ["salon-airy", "頭のこりを、気持ちよくほぐします。", "頭まわりを、気持ちよくほぐします。"],
  ["restaurant-street", "炭火でじっくり焼きました。", "◯◯ でじっくり焼きました。"],
  ["restaurant-mono", "塩と香草だけで、じっくり焼き上げます。", "◯◯ と香草で、じっくり焼き上げます。"],
  ["sign-local", "看板のほか、車や室内のサインまで幅広く承ります。", "看板のほか、◯◯ のサインまで承ります。"],
];
/** 事実の言い切りをやめて、だれにでも当てはまる文にしたもの(「◯」は要らない。見本の文としては、作成時の指紋で数える) */
const NO_MARK = new Set(["はい。お話をうかがってから進めますので、はじめての方もご安心ください。", "頭まわりを、気持ちよくほぐします。"]);
/** 探した言葉に当たるが、わざと残す文(見本の ID・文・理由)。理由が「どのお店でも言える一般の説明」「お店の意見・雰囲気」のもの。黙って言葉を外さず、ここに書く */
const KEEP: readonly { id: string; value: string; why: string }[] = [
  { id: "sign-sales", value: "電気工事を含む場合があります。", why: "「場合があります」と控えめに言っている料金表の注意書きで、約束ではない" },
];
/** 「例: 」で始まる文: 「◯」の代わりに、お店の実際の内容に書き換える前の例だと分かる(飲食の見本の、よくある質問の答えと同じ形) */
const isExample = (v: string) => v.trim().startsWith("例:");
/** 直した見出し・ラベル(短いので、見本の文としては数えない): 前の言い切りが、どの見本にも残っていない */
const FACT_HEADS = ["近くの食材", "自社工場で製作", "髪にやさしい薬剤選び", "ダメージを抑える工夫", "見積もりが早い", "納期が読める", "デザインから取り付けまで自社で", "取り付け後もすぐ駆けつけます", "個室をつくる", "すぐに伺えるエリア", "自社の職人の人数", "地元の職人が", "納期の目安をお伝え", "から引き、味つけ"];

describe("見本の文章: お店の事実かもしれない言い切りは、「◯◯」にしてある(C1)", () => {
  const leavesOf = (t: (typeof LP_TEMPLATES)[number]) => [
    { where: "summary", value: t.summary },
    ...t.tags.map((v, i) => ({ where: `tags.${i}`, value: v })),
    ...t.sections.flatMap((s) => stringLeaves(s.props).map(({ path, value }) => ({ where: `${s.type}.${path}`, value }))),
  ];

  it.each(LP_TEMPLATES.map((t) => [t.id, t] as const))("%s: 探した言葉(事実の言い切り)が、「◯」も「例:」もない文に 0 件(わざと残す文を除く)", (id, t) => {
    const hits = leavesOf(t).filter(({ value }) => FACT_RE.test(value) && !value.includes("◯") && !isExample(value) && !KEEP.some((k) => k.id === id && k.value === value));
    expect(hits.map((h) => `${h.where}: ${h.value}`)).toEqual([]);
  });

  it("わざと残す文(KEEP)は、探した言葉に当たる文だけで、見本の中に今もある(理由つき。黙って言葉を外さない)", () => {
    for (const k of KEEP) {
      const t = LP_TEMPLATES.find((x) => x.id === k.id)!;
      expect(k.why.length, `${k.id}: 理由`).toBeGreaterThan(5);
      expect(FACT_RE.test(k.value), `${k.value}: 探した言葉に当たる`).toBe(true);
      expect(leavesOf(t).some((l) => l.value === k.value), `${k.id}: 見本の中にある`).toBe(true);
    }
  });

  it("restaurant-wa: 書き方をそろえた(「引き」→「ひき」。43 行の「ひいています」と同じ)", () => {
    const wa = LP_TEMPLATES.find((x) => x.id === "restaurant-wa")!;
    const all = leavesOf(wa).map((l) => l.value);
    expect(all.some((v) => v.includes("だしは ◯◯ からひき、味つけは控えめに。"))).toBe(true);
  });

  it("探す言葉の検査は、前の文を足すと拾う(0 件が、言葉を探せていない結果ではない)", () => {
    const caught = FACT_FIXED.filter(([, before]) => FACT_RE.test(before));
    expect(caught.length).toBeGreaterThanOrEqual(30);
    // 今回(1 回目の直し)の前の文も拾う: 承る・お引き受け・お渡し・契約・抑えた・頭のこり・炭火・塩と香草だけ・お一人ずつ
    for (const b of ["電気工事も含めて、一括でお引き受けします。", "定期点検の契約も承ります。", "赤みを抑えた、くすみのある色合いに。", "頭のこりを、気持ちよくほぐします。", "炭火でじっくり焼きました。", "塩と香草だけで、じっくり焼き上げます。", "ご予約は、お一人ずつ。", "さらりとした手ざわりに整えます。"]) expect(FACT_RE.test(b), b).toBe(true);
    expect(FACT_RE.test("素材はなるべく近くの農家さんから。")).toBe(true);
    expect(FACT_RE.test("頭皮にやさしい植物由来の染料です。")).toBe(true);
    expect(FACT_RE.test("素材はなるべく ◯◯ から。")).toBe(false);
  });

  it.each(LP_TEMPLATES.map((t) => [t.id, t] as const))("%s: 前の文・前の見出しが残っていない", (_id, t) => {
    const all = leavesOf(t).map((l) => l.value);
    for (const [id, before] of FACT_FIXED) {
      if (id !== t.id) continue;
      // 前の文が、「◯」のない文として残っていない(「◯」入りの文の一部として残るのはよい)
      expect(all.some((v) => v.includes(before) && !v.includes("◯") && !isExample(v)), `前の文: ${before}`).toBe(false);
    }
    for (const head of FACT_HEADS) expect(all.some((v) => v === head || v.includes(head)), `前の見出し: ${head}`).toBe(false);
  });

  it.each(FACT_FIXED.map((f) => [f[0], f[2], f] as const))("%s: 直した文「%s」は、「◯」を含み、見本から作ったページの「見本の文」に数えられる", (id, _label, [, , now]) => {
    const t = LP_TEMPLATES.find((x) => x.id === id)!;
    const doc = buildTemplateDoc(t, counter());
    const found = doc.sections.flatMap((s) => stringLeaves(s.props).filter((l) => l.value.includes(now)).map((l) => ({ id: s.id, ...l })));
    expect(found.length, `見本の中にある: ${now}`).toBeGreaterThan(0);
    const left = sampleLeft(doc);
    for (const f of found) {
      // 言い切りをやめて、一般の文にしたもの(◯ は要らない)は、指紋で数える
      if (!NO_MARK.has(now) && !isExample(now)) expect(f.value, "「◯」を含む").toContain("◯");
      if (isExample(now)) expect(isExample(f.value), "「例: 」で始まる").toBe(true);
      expect(left.items.some((i) => i.sectionId === f.id && i.path === f.path), `見本の文の一覧(sampleLeft)に入る: ${f.path}`).toBe(true);
    }
  });

  it.each(FACT_FIXED.map((f) => [f[0], f[1], f] as const))("%s: すでにあるページ(前の文 + 作成時の指紋)の数え方は、直す前と同じ: 「%s」", (id, _label, [, before, now]) => {
    const t = LP_TEMPLATES.find((x) => x.id === id)!;
    const doc = buildTemplateDoc(t, counter());
    const target = doc.sections.flatMap((s) => stringLeaves(s.props).filter((l) => l.value.includes(now)).map((l) => ({ id: s.id, ...l })))[0];
    // 直す前に作ったページ: 前の文(「◯」なし)が入っていて、その指紋が保存されている
    const oldLeaf = target.value.replace(now, before);
    expect(oldLeaf).not.toContain("◯");
    const old = json(doc) as LpDoc;
    const edited = setSectionProp(old, target.id, target.path, oldLeaf) as LpDoc;
    const withHash: LpDoc = { ...edited, sample: { template: t.id, hashes: { ...doc.sample!.hashes, [`${target.id}.${target.path}`]: sampleHash(oldLeaf) } } };
    const counted = sampleLeft(withHash).items.some((i) => i.sectionId === target.id && i.path === target.path);
    // 前の文が 10 文字以上なら、指紋で今までどおり数える(見本のコードが変わっても、ページが持つ指紋で決まる)
    expect(counted, oldLeaf.length >= SAMPLE_MIN_LENGTH ? "指紋で数える" : "短い文は、もともと数えない").toBe(oldLeaf.length >= SAMPLE_MIN_LENGTH);
    // 書き換えたら、数えない(今までどおり)
    const rewritten = setSectionProp(withHash, target.id, target.path, "お店の内容に書き換えた文章です。") as LpDoc;
    expect(sampleLeft(rewritten).items.some((i) => i.sectionId === target.id && i.path === target.path)).toBe(false);
  });
});

// ─────────────── B3: 見本・ページの種類・初期の文に「](」が無い ───────────────
// 「](」が入っていると、太字・リンクを使える欄で、リンクの書き方([文字](行き先))に化ける。PR #40 のときは 1 回だけ手で確かめた。これは、いつも動く試験にしたもの
describe("見本・ページの種類・初期の文に、リンクの記号「](」が入っていない(B3)", () => {
  const LINK_MARK = "](";
  /** 文書の中の文字の葉を、全部たどる(内容・ヘッダー・リンク先・写真の場所なども、文字の葉として同じに調べる。「](」は URL にも要らない) */
  const linkLeaves = (doc: unknown) => stringLeaves(doc).filter((l) => l.value.includes(LINK_MARK));
  const countLeaves = (doc: unknown) => stringLeaves(doc).length;

  it("調べる道具は、見本の文に「[あ](/x)」を足すと拾う(0 件が、探せていない結果ではない)", () => {
    const doc = buildTemplateDoc(LP_TEMPLATES[0], counter());
    expect(linkLeaves(doc)).toEqual([]);
    const first = doc.sections.find((s) => stringLeaves(s.props).length > 0)!;
    const target = stringLeaves(first.props)[0];
    const bad = setSectionProp(doc, first.id, target.path, `${target.value}[あ](/x)`) as LpDoc;
    expect(linkLeaves(bad).map((l) => l.value)).toEqual([`${target.value}[あ](/x)`]);
  });

  it.each(LP_TEMPLATES.map((t) => [t.id, t] as const))("見本 %s(buildTemplateDoc で作った文書): 文字の葉に「](」が 0 件", (_id, t) => {
    const doc = buildTemplateDoc(t, counter());
    expect(countLeaves(doc), "調べた葉の数").toBeGreaterThan(50);
    expect(linkLeaves(doc).map((l) => `${l.path}: ${l.value}`)).toEqual([]);
  });

  it.each(LP_PAGE_KINDS.map((k) => [k.id, k] as const))("ページの種類 %s(buildPageKindDoc で作った文書): 文字の葉に「](」が 0 件", (_id, k) => {
    const doc = buildPageKindDoc(k, null, counter());
    expect(countLeaves(doc), "調べた葉の数").toBeGreaterThan(10);
    expect(linkLeaves(doc).map((l) => `${l.path}: ${l.value}`)).toEqual([]);
  });

  it("全部の種類・全部のデザイン案の初期の文(newSection で作ったもの): 文字の葉に「](」が 0 件", () => {
    let leaves = 0;
    let sections = 0;
    const hits: string[] = [];
    for (const type of LP_SECTION_TYPES) {
      for (const v of LP_SECTIONS[type].variants) {
        const s = { ...newSection(type, "a1"), variant: v.id } as LpSection;
        sections++;
        leaves += countLeaves(s);
        for (const l of linkLeaves(s)) hits.push(`${type}/${v.id} ${l.path}: ${l.value}`);
      }
    }
    expect(sections, "調べた(種類 × デザイン案)の数").toBeGreaterThan(LP_SECTION_TYPES.length);
    expect(leaves, "調べた葉の数").toBeGreaterThan(300);
    expect(hits).toEqual([]);
  });
});

// ─────────────── B7: 52f5746(PR #35 の直前の main)が作った文書を固定して比べる ───────────────
// いまの見本から作った文書に、前の文と指紋を付け直す形(上の試験)ではなく、前のコードが本当に作った文書を、そのまま固定して読む。
// 作り方は fixtures/gen-template-docs.mts.txt の先頭(52f5746 を別の一時のフォルダーで動かして作った)
describe("すでにあるページ: 52f5746 が作った見本の文書を固定して、いまのコードで数えた結果が、そのときの一覧と同じ(B7)", () => {
  type Pinned = { commit: string; templates: Record<string, { doc: LpDoc; total: number; left: { sectionId: string; path: string }[] }> };
  const P = pinned as unknown as Pinned;
  const keyOf = (i: { sectionId: string; path: string }) => `${i.sectionId}\t${i.path}`;

  it("固定したもの: 52f5746 の、12 の見本すべて(FACT_FIXED に出てくる見本を含む)。どれも指紋つきで、数えた場所がある", () => {
    expect(P.commit).toBe("52f57460783fcd3741f70f6064a8df1593656d1e");
    expect(Object.keys(P.templates).sort()).toEqual([...ID_LIST].sort());
    for (const [id] of FACT_FIXED) expect(P.templates[id], `FACT_FIXED の見本 ${id}`).toBeDefined();
    for (const [id, t] of Object.entries(P.templates)) {
      expect(t.doc.sample?.template, id).toBe(id);
      expect(Object.keys(t.doc.sample!.hashes).length, `${id}: 指紋`).toBeGreaterThan(0);
      expect(t.left.length, `${id}: 数えた場所`).toBeGreaterThan(0);
      expect(t.left.length, `${id}: total と同じ`).toBe(t.total);
    }
  });

  it("固定した文書は、本当に前の文書: FACT_FIXED の「前の文」が、文の一部として入っていて、その文が 10 文字以上なら数えた場所にある", () => {
    for (const [id, before] of FACT_FIXED) {
      const t = P.templates[id];
      const hits = t.doc.sections.flatMap((s) => stringLeaves(s.props).filter((l) => l.value.includes(before) && !l.value.includes("◯")).map((l) => ({ sectionId: s.id, path: l.path, len: l.value.length })));
      expect(hits.length, `${id}: 前の文が入っている「${before}」`).toBeGreaterThan(0);
      const counted = new Set(t.left.map(keyOf));
      for (const h of hits) expect(counted.has(keyOf(h)), `${id}: ${h.path}`).toBe(h.len >= SAMPLE_MIN_LENGTH);
    }
  });

  it.each(Object.keys(pinned.templates).map((id) => [id] as const))("%s: いまの sampleLeft が数える場所(と総数)は、固定した一覧と同じ", (id) => {
    const t = P.templates[id];
    const now = sampleLeft(t.doc);
    expect(now.total).toBe(t.total);
    expect(now.items.map(keyOf).sort()).toEqual(t.left.map(keyOf).sort());
  });

  it.each(Object.keys(pinned.templates).map((id) => [id] as const))("%s: 数えている場所を 1 つずつ書き換えると、その場所は数えない(ほかの場所は変わらない)", (id) => {
    const t = P.templates[id];
    const all = new Set(t.left.map(keyOf));
    for (const item of t.left) {
      const rewritten = setSectionProp(json(t.doc), item.sectionId, item.path, "お店の内容に書き換えた文章です。") as LpDoc;
      const left = new Set(sampleLeft(rewritten).items.map(keyOf));
      const want = new Set(all);
      want.delete(keyOf(item));
      expect([...left].sort(), `${id} ${item.path}`).toEqual([...want].sort());
    }
  });
});
