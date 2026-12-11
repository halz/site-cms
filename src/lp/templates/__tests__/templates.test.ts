// 見本(src/lp/templates)の検査(設計 9 章。段階 8): 12 の見本が、表 A・表 C のとおりに作られ、文字数・項目数の上限に収まり、
// 正規化しても変わらず、公開ページとして描ける。サンプルの文章は数字・固有名詞を「◯」で伏せている
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { defaultProps, LP_SECTION_TYPES, LP_SECTIONS, normalizeLpDoc, normalizeProps, type LpDoc, variantUsesImage } from "@/lp/core/doc";
import { checkPalette } from "@/lp/core/color";
import { styledColors } from "@/lp/core/style";
import { SAMPLE_MIN_LENGTH, sampleLeft, stringLeaves } from "@/lp/core/sample";
import { setSectionProp } from "@/lp/core/edit";
import { FULL_DATA, EMPTY_DATA } from "@/lp/core/__tests__/fixtures";
import { LpView } from "@/lp/ui/lp-view";
import { buildTemplateDoc, businessKindOf, getTemplate, industryFromBusinessKind, LP_TEMPLATES, LP_TEMPLATE_INDUSTRIES } from "..";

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
