// 見本(src/lp/templates)の検査: どの見本も、いまあるセクションとデザイン案だけで作られ、文字数・項目数の上限に収まり、
// 正規化しても変わらず、公開ページとして描ける。サンプルの文章は数字・固有名詞を「◯」で伏せている
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { defaultProps, LP_SECTION_TYPES, LP_SECTIONS, normalizeLpDoc, normalizeProps, type LpDoc, variantUsesImage } from "@/lp/core/doc";
import { SAMPLE_MIN_LENGTH, sampleLeft, stringLeaves } from "@/lp/core/sample";
import { setSectionProp } from "@/lp/core/edit";
import { FULL_DATA, EMPTY_DATA } from "@/lp/core/__tests__/fixtures";
import { LpView } from "@/lp/ui/lp-view";
import { buildTemplateDoc, businessKindOf, getTemplate, industryFromBusinessKind, LP_TEMPLATES, LP_TEMPLATE_INDUSTRIES } from "..";

const ID_LIST = ["salon-airy", "salon-pop", "restaurant-greige", "restaurant-mono"];
const counter = () => {
  let n = 0;
  return () => `t${++n}`;
};
const json = <T,>(v: T): T => JSON.parse(JSON.stringify(v));

describe("見本の見た目(P5a: 4 つの見本の値は変えない)", () => {
  const EXPECTED = {
    "salon-airy": { palette: "sage", font: "sans", motion: "subtle" },
    "salon-pop": { palette: "rose", font: "sans", motion: "lively" },
    "restaurant-greige": { palette: "linen", font: "serif", motion: "subtle" },
    "restaurant-mono": { palette: "mono", font: "sans", motion: "none" },
  };
  it.each(LP_TEMPLATES)("$id: 配色・書体・動きはこれまでのまま。スタイル・色・密度は付けない(従来の見た目)", (t) => {
    const doc = buildTemplateDoc(t, counter());
    expect(doc.theme).toMatchObject({ ...EXPECTED[t.id as keyof typeof EXPECTED], layout: "standard" });
    for (const k of ["style", "color", "density"]) expect(doc.theme).not.toHaveProperty(k);
  });
});

describe("見本の一覧", () => {
  it("ID は固定の 4 つ(templates-12.json と同じ)・重ならない", () => {
    expect(LP_TEMPLATES.map((t) => t.id)).toEqual(ID_LIST);
    expect(getTemplate("salon-pop")?.label).toBe("ポップ");
    expect(getTemplate("nothing")).toBeNull();
    expect(getTemplate(null)).toBeNull();
  });

  it("業種は見本の業種に存在する", () => {
    const ind = new Set(LP_TEMPLATE_INDUSTRIES.map((i) => i.id));
    for (const t of LP_TEMPLATES) expect(ind.has(t.industry)).toBe(true);
    expect(businessKindOf("salon")).toBe("美容室・サロン");
    expect(businessKindOf("restaurant")).toBe("飲食店");
  });

  it("業種の文字から絞り込みの初期値を決める", () => {
    expect(industryFromBusinessKind("美容室・サロン")).toBe("salon");
    expect(industryFromBusinessKind("飲食店")).toBe("restaurant");
    expect(industryFromBusinessKind("カフェ")).toBe("restaurant");
    expect(industryFromBusinessKind("看板製作")).toBeNull();
    expect(industryFromBusinessKind("")).toBeNull();
  });

  it("4 つは見分けがつく(配色・書体・動き・セクションの並びのどれかが違う)", () => {
    const sig = (t: (typeof LP_TEMPLATES)[number]) => JSON.stringify([t.theme, t.fixedCta, t.sections.map((s) => `${s.type}:${s.variant}`)]);
    expect(new Set(LP_TEMPLATES.map(sig)).size).toBe(4);
    // 並びだけでなく、配色か書体も 4 つとも違う組み合わせ
    expect(new Set(LP_TEMPLATES.map((t) => `${t.theme.palette}/${t.theme.font}/${t.theme.motion}`)).size).toBe(4);
  });
});

describe.each(LP_TEMPLATES)("見本 $id", (t) => {
  it("カードの表示(名前 12 字・説明 30 字・タグ 3 つ × 8 字)に収まる", () => {
    expect(t.label.length).toBeGreaterThan(0);
    expect(t.label.length).toBeLessThanOrEqual(12);
    expect(t.summary.length).toBeLessThanOrEqual(30);
    expect(t.tags.length).toBeLessThanOrEqual(3);
    for (const tag of t.tags) expect(tag.length).toBeLessThanOrEqual(8);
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
    expect(doc.theme).toMatchObject(t.theme);
    expect(doc.fixedCta.mode).toBe(t.fixedCta);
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

  it("写真なしで成り立つデザイン案だけを使う(写真が主役のメインビジュアルは中央寄せ。写真つきの料金・流れ・コンセプトは使わない)", () => {
    for (const s of t.sections) {
      if (s.type === "hero") expect(s.variant).toBe("center");
      else if (s.type !== "people" && s.type !== "contact") expect(variantUsesImage(s.type, s.variant), `${s.type}:${s.variant}`).toBe(false);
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

  it("人・スタッフの丸(写真なしのとき名前の頭文字)が、人ごとに変わる。1 人を大きく出す形(灰色の大きな面)は、写真なしでは使わない", () => {
    const doc = buildTemplateDoc(t, counter());
    for (const s of doc.sections.filter((x) => x.type === "people")) {
      const items = (s.props as { items: { name: string; photo: string | null }[] }).items;
      const initials = items.map((i) => i.name.trim().slice(0, 1));
      // 「一覧」は丸を出さない(頭文字は見えない)
      if (s.variant !== "list") expect(new Set(initials).size, `${t.id}: ${initials.join("")}`).toBe(initials.length);
      expect(s.variant).not.toBe("feature");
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
      // 見出しのあるセクションは、その見出しが出る(写真が無いと何も出ないギャラリーと、連絡手段の設定が要る予約・問い合わせは除く)
      for (const s of doc.sections) {
        const heading = (s.props as { heading?: string }).heading;
        if (heading && s.type !== "gallery" && s.type !== "contact") expect(html, `${s.type} が描かれていない`).toContain(heading);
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
