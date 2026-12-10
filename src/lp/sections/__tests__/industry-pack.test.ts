// 段階 2D(前半)で足した 4 種類(サービス一覧 service / 注意事項 notes / 対応エリア area / 取引先 clients)のテスト。
// 登録(4 つのファイル・並び・ヘッダーの名前・AI・追加画面のまとまり)、正規化と上限、地名の区切りの統一、空の項目の扱い、列数、英字ラベルと章の番号、
// 「サンプルのまま」の数え方(見本の「◯」)、AI が事実を変えないこと、lp-industry.css の規則の詳しさ
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { areaListCols, areaTierCols, clientsCols, notesBoxCols, notesCardCols, serviceCols, serviceListCols } from "@/lp/core/columns";
import { autoEyebrow, isChapter, planChapters } from "@/lp/core/chapters";
import { defaultProps, type LpData, type LpSection, type LpSectionOf, LP_HEADER_LINK_LABELS, LP_SECTION_TYPES, LP_SECTIONS, newSection, normalizeLpDoc, starterDoc } from "@/lp/core/doc";
import { EMPTY_DATA, INDUSTRY_TYPES, NEW_TYPES_C } from "@/lp/core/__tests__/fixtures";
import { AREA_PLACES_MAX, AREA_PLACES_TEXT_MAX, splitPlaces, unifyPlaces } from "@/lp/core/industry";
import { LP_LIST_MAX } from "@/lp/core/kit";
import { sampleLeft } from "@/lp/core/sample";
import { plainText } from "@/lp/ui/section-kit";
import { LpSectionView } from "../views";
import { proposalSchema, SECTION_AI_FIELDS } from "../ai-schemas";
import { LP_SECTION_ORDER, SECTION_DEFS } from "../defs";
import { AREA_LIMITS, areaShown } from "../industry/area/def";
import { CLIENTS_LIMITS } from "../industry/clients/def";
import { NOTES_LIMITS } from "../industry/notes/def";
import { SERVICE_LIMITS } from "../industry/service/def";

type T = "service" | "notes" | "area" | "clients";
const IMG = "/site-assets/00000000000000000000000000000001";
const x = (n: number, s = "あ") => s.repeat(n);

function norm<K extends T>(type: K, props: unknown, variant = LP_SECTIONS[type].variants[0].id): LpSectionOf<K> {
  return normalizeLpDoc({ v: 1, sections: [{ id: "a1", type, variant, hidden: false, props }] }).sections[0] as LpSectionOf<K>;
}
const html = (s: LpSection, opts: { editing?: boolean; data?: LpData } = {}) => renderToStaticMarkup(createElement(LpSectionView, { section: s, data: opts.data ?? EMPTY_DATA, text: plainText, editing: opts.editing ?? false }));
const make = (type: T, variant: string, props: Record<string, unknown>): LpSection => {
  const s = newSection(type, "t1");
  return { ...s, variant, props: { ...s.props, ...props } } as LpSection;
};

describe("登録", () => {
  it("4 種類とも、4 つのファイル(def・view・fields・ai-schema)がそろい、レジストリに入っている", () => {
    for (const t of NEW_TYPES_C) {
      for (const f of ["def.ts", "view.tsx", "fields.tsx", "ai-schema.ts"]) expect(existsSync(join(__dirname, "../industry", t, f)), `${t}/${f}`).toBe(true);
      expect(LP_SECTION_TYPES).toContain(t);
      expect(LP_SECTION_ORDER).toContain(t);
      expect(SECTION_DEFS[t as T].type).toBe(t);
      expect(SECTION_DEFS[t as T].addGroup).toBe("industry");
      expect(LP_HEADER_LINK_LABELS[t].trim()).not.toBe("");
      expect(Object.keys(SECTION_AI_FIELDS)).toContain(t);
      expect(LP_SECTIONS[t].variants).toHaveLength(3);
    }
  });
  it("デザイン案の ID(サービス: カード・一覧・写真つき / 注意事項: 枠・カード・開閉 / エリア: タグ・階層・一覧 / 取引先: 名前・ロゴ・種別)。写真を使うのは、写真つきだけ", () => {
    expect(LP_SECTIONS.service.variants.map((v) => v.id)).toEqual(["cards", "list", "photo"]);
    expect(LP_SECTIONS.notes.variants.map((v) => v.id)).toEqual(["box", "cards", "accordion"]);
    expect(LP_SECTIONS.area.variants.map((v) => v.id)).toEqual(["tags", "tiers", "list"]);
    expect(LP_SECTIONS.clients.variants.map((v) => v.id)).toEqual(["names", "logos", "kinds"]);
    expect(LP_SECTIONS.service.variants.map((v) => LP_SECTIONS.service.variants.length && SECTION_DEFS.service.usesImage?.(v.id))).toEqual([false, false, true]);
  });
  it("新しいページ(starterDoc)には、4 種類は入らない", () => {
    const d = starterDoc(() => "s");
    for (const t of NEW_TYPES_C) expect(d.sections.map((s) => s.type)).not.toContain(t);
  });
  it("追加画面の「業種向け」に 6 種類(定義の addGroup。P7a の 4 種類 + P7b の 2 種類)", () => {
    expect(LP_SECTION_TYPES.filter((t) => SECTION_DEFS[t].addGroup === "industry").sort()).toEqual([...INDUSTRY_TYPES].sort());
  });
});

describe("正規化と文字数の上限(画面の入力・保存で同じ)", () => {
  it("サービス一覧: 上限ちょうど・+1・件数 12・札は 4 つ固定", () => {
    const item = { name: x(SERVICE_LIMITS.name + 1), desc: x(SERVICE_LIMITS.desc + 1), tags: [x(11), x(11), x(11), x(11), x(11)], image: IMG };
    const p = norm("service", { eyebrow: x(50), heading: x(50), lead: x(200), footnote: x(200), items: Array.from({ length: 30 }, () => item) }).props;
    expect(p.items).toHaveLength(LP_LIST_MAX.service);
    expect(p.eyebrow).toHaveLength(24);
    expect(p.heading).toHaveLength(24);
    expect(p.lead).toHaveLength(60);
    expect(p.footnote).toHaveLength(80);
    expect(p.items[0].name).toHaveLength(SERVICE_LIMITS.name);
    expect(p.items[0].desc).toHaveLength(SERVICE_LIMITS.desc);
    expect(p.items[0].tags).toEqual([x(10), x(10), x(10), x(10)]);
    expect(norm("service", { items: [{ name: "a" }] }).props.items[0].tags).toEqual(["", "", "", ""]);
  });
  it("注意事項: 上限・件数 8・重要の印は真偽値", () => {
    const p = norm("notes", { items: Array.from({ length: 20 }, () => ({ title: x(30), body: x(300), important: "yes" })) }).props;
    expect(p.items).toHaveLength(LP_LIST_MAX.notes);
    expect(p.items[0].title).toHaveLength(NOTES_LIMITS.title);
    expect(p.items[0].body).toHaveLength(NOTES_LIMITS.body);
    expect(p.items[0].important).toBe(false);
    expect(norm("notes", { items: [{ title: "a", important: true }] }).props.items[0].important).toBe(true);
  });
  it("対応エリア: グループ 4・まとまりの名前 12・ひとこと 20・地名の欄 400 文字", () => {
    const p = norm("area", { groups: Array.from({ length: 9 }, () => ({ label: x(20), note: x(40), places: x(1000) })) }).props;
    expect(p.groups).toHaveLength(LP_LIST_MAX.areaGroups);
    expect(p.groups[0].label).toHaveLength(AREA_LIMITS.label);
    expect(p.groups[0].note).toHaveLength(AREA_LIMITS.note);
    expect(p.groups[0].places).toHaveLength(AREA_LIMITS.places);
  });
  it("取引先: 件数 24・名前と種別の上限", () => {
    const p = norm("clients", { items: Array.from({ length: 40 }, () => ({ name: x(80), kind: x(40), logo: IMG })) }).props;
    expect(p.items).toHaveLength(LP_LIST_MAX.clients);
    expect(p.items[0].logo).toBe(IMG);
    expect(p.items[0].name).toHaveLength(CLIENTS_LIMITS.name);
    expect(p.items[0].kind).toHaveLength(CLIENTS_LIMITS.kind);
    expect([CLIENTS_LIMITS.name, CLIENTS_LIMITS.kind]).toEqual([24, 10]); // 仕様 1.2・6.1 の値
  });
  it("知らないデザイン案は、その種類の最初の案になる。壊れた値は既定に戻る", () => {
    for (const t of NEW_TYPES_C) expect(norm(t as T, {}, "nope").variant).toBe(LP_SECTIONS[t].variants[0].id);
    for (const t of NEW_TYPES_C) expect(norm(t as T, { items: "x", groups: 5, heading: 7 }).props).toEqual(expect.objectContaining({ heading: (defaultProps(t) as { heading: string }).heading }));
  });
  it("安全でない画像(javascript: など)は取り除かれる", () => {
    expect(norm("clients", { items: [{ name: "a", logo: "javascript:alert(1)" }] }).props.items[0].logo).toBeNull();
    expect(norm("service", { items: [{ name: "a", image: "data:text/html,x" }] }).props.items[0].image).toBeNull();
  });
});

describe("対応エリアの地名: 区切りの統一", () => {
  it("読点・カンマ・全角カンマ・改行は「、」にそろい、空と前後の空白は除かれる", () => {
    expect(unifyPlaces("渋谷区,新宿区，世田谷区、中野区\n練馬区")).toBe("渋谷区、新宿区、世田谷区、中野区、練馬区");
    expect(unifyPlaces(" 渋谷区 、、 新宿区 ,\n\n")).toBe("渋谷区、新宿区");
    expect(unifyPlaces("")).toBe("");
    expect(norm("area", { groups: [{ label: "a", note: "", places: "A,B，C\nD" }] }).props.groups[0].places).toBe("A、B、C、D");
  });
  it("表示のとき: 同じ名前は 1 つ・40 か所まで。1 か所の文字は切らない(全文のまま)", () => {
    expect(splitPlaces("A、B、A、C")).toEqual(["A", "B", "C"]);
    expect(splitPlaces(Array.from({ length: 80 }, (_, i) => `地${i}`).join("、"))).toHaveLength(AREA_PLACES_MAX);
    const long = "神奈川県横浜市青葉区あざみ野"; // 13 字
    expect(splitPlaces(long)).toEqual([long]);
    expect(splitPlaces(x(30))).toEqual([x(30)]);
    expect(splitPlaces(`${x(30)}、${x(30)}`), "全文が同じなら 1 つ").toEqual([x(30)]);
    expect(splitPlaces(`${x(13)}い、${x(13)}う`), "先頭の 12 字が同じでも、全文が違えば別の地名").toHaveLength(2);
  });
  it("1 つの欄は 400 字まで・区切りの統一・40 か所までは変わらない", () => {
    expect(unifyPlaces(x(500))).toHaveLength(AREA_PLACES_TEXT_MAX);
    expect(unifyPlaces("A,B\nC")).toBe("A、B、C");
  });
  it("地名が 1 か所もないまとまりは出さない(見出しだけのまとまり)", () => {
    expect(areaShown([{ label: "見出しだけ", note: "", places: "" }, { label: "あり", note: "", places: "A、B" }]).map((g) => g.i)).toEqual([1]);
  });
});

describe("空の項目は出さない・0 個ならセクションごと出さない(編集画面は出す)", () => {
  const empties: [T, string, Record<string, unknown>][] = [
    ["service", "cards", { items: [{ name: "", desc: "", tags: ["出張可", "", "", ""], image: null }] }],
    ["notes", "box", { items: [{ title: "", body: "", important: true }] }],
    ["area", "tags", { groups: [{ label: "見出しだけ", note: "ひとこと", places: "" }] }],
    ["clients", "names", { items: [{ name: "", kind: "法人", logo: null }] }],
  ];
  it.each(empties)("%s: 中身のない項目だけなら、公開ページに何も出ない(0 個 = セクションなし)", (type, variant, props) => {
    expect(html(make(type, variant, props))).toBe("");
    expect(html(make(type, variant, props), { editing: true })).not.toBe("");
  });
  it("空の項目が混じっていても、残りの個数で数え直す(サービス: 3 個のうち 1 個が空 → 2 個 = 2 列)", () => {
    const h = html(make("service", "cards", { items: [{ name: "A", desc: "", tags: ["", "", "", ""], image: null }, { name: "", desc: "", tags: ["", "", "", ""], image: null }, { name: "C", desc: "", tags: ["", "", "", ""], image: null }] }));
    expect(h).toContain('data-lp-cols="2"');
    expect(h.match(/<li/g)).toHaveLength(2);
  });
  it("ロゴだけで名前のない取引先は、ロゴとして出る(名前の取引先と数える)", () => {
    const h = html(make("clients", "logos", { items: [{ name: "", kind: "", logo: IMG }] }));
    expect(h).toContain(IMG);
  });
});

describe("項目の数で変わる列数(core/columns.ts)", () => {
  it("サービス(カード・写真つき): 1〜3 個はその数・4 個は 2×2・5〜6 個は 3 列・7 個以上は 4 列", () => {
    expect([1, 2, 3, 4, 5, 6, 7, 8, 12].map(serviceCols)).toEqual([1, 2, 3, 2, 3, 3, 4, 4, 4]);
  });
  it("サービス(一覧)・注意事項(枠): 5 個までは 1 列・6 個から 2 列", () => {
    expect([1, 5, 6, 12].map(serviceListCols)).toEqual([1, 1, 2, 2]);
    expect([1, 5, 6, 8].map(notesBoxCols)).toEqual([1, 1, 2, 2]);
  });
  it("注意事項(カード): 1 個は 1 列・3 個は 3 列・そのほかは 2 列", () => {
    expect([1, 2, 3, 4, 5, 8].map(notesCardCols)).toEqual([1, 2, 3, 2, 2, 2]);
  });
  it("対応エリア(階層): 1・2・3 個はその数・4 個は 2×2。地名の一覧: 4 か所まではその数・5〜6 か所は 3 列(4 + 1 の余りを避ける)・7 か所から 4 列(8 か所 = 4 列 × 2 行・40 か所 = 4 列 × 10 行)", () => {
    expect([1, 2, 3, 4].map(areaTierCols)).toEqual([1, 2, 3, 2]);
    expect([1, 2, 3, 4, 5, 6, 7, 8, 11, 12, 40].map(areaListCols)).toEqual([1, 2, 3, 4, 3, 3, 4, 4, 4, 4, 4]);
  });
  it("取引先: 1〜4 個はその数・5 個は 4 列・6 個は 3 列・7 個から 4 列", () => {
    expect([1, 2, 3, 4, 5, 6, 7, 24].map(clientsCols)).toEqual([1, 2, 3, 4, 4, 3, 4, 4]);
  });
  it("どの関数も、0 以下でも 1 以上を返す(空のときに NaN・0 列にならない)", () => {
    for (const f of [serviceCols, serviceListCols, notesBoxCols, notesCardCols, areaTierCols, areaListCols, clientsCols]) expect(f(0)).toBeGreaterThanOrEqual(1);
  });
  it("表示に出る data-lp-cols が、列数の関数と同じ", () => {
    const items = (n: number) => Array.from({ length: n }, (_, i) => ({ name: `名${i}`, desc: "説明", tags: ["", "", "", ""], image: null }));
    for (const n of [1, 2, 3, 4, 5, 6, 8]) expect(html(make("service", "cards", { items: items(n) })), `service ${n}`).toContain(`data-lp-cols="${serviceCols(n)}"`);
    for (const n of [1, 2, 3, 6]) expect(html(make("notes", "cards", { items: Array.from({ length: n }, (_, i) => ({ title: `題${i}`, body: "本文", important: false })) })), `notes ${n}`).toContain(`data-lp-cols="${notesCardCols(n)}"`);
    for (const n of [1, 5, 7]) expect(html(make("clients", "names", { items: Array.from({ length: n }, (_, i) => ({ name: `社${i}`, kind: "", logo: null })) })), `clients ${n}`).toContain(`data-lp-cols="${clientsCols(n)}"`);
  });
});

describe("英字ラベル(自動)と章の番号", () => {
  it("4 種類とも英字ラベルを補い、章の番号を振る", () => {
    expect([autoEyebrow("service"), autoEyebrow("notes"), autoEyebrow("area"), autoEyebrow("clients")]).toEqual(["SERVICE", "NOTICE", "AREA", "CLIENTS"]);
    const secs = NEW_TYPES_C.map((t, i) => ({ ...newSection(t, `s${i}`) }) as LpSection);
    for (const s of secs) expect(isChapter(s)).toBe(true);
    expect([...planChapters(secs).values()]).toEqual([1, 2, 3, 4]);
  });
  it("英字ラベルは 24 文字まで。空のままなら自動(保存は空)", () => {
    expect(norm("service", { eyebrow: x(30, "A") }).props.eyebrow).toHaveLength(24);
    expect(norm("notes", { eyebrow: "" }).props.eyebrow).toBe(""); // 保存は空のまま。表示のときに自動で補う
  });
  it("見出し・要約・英字ラベルがすべて空なら、番号は振らない(見出しの型を使わない使い方)", () => {
    const s = { ...newSection("service", "s1"), props: { ...newSection("service", "s1").props, eyebrow: "", heading: "", lead: "" } } as LpSection;
    expect(isChapter(s)).toBe(false);
  });
});

describe("「サンプルのまま」: 見本の「◯」", () => {
  it("既定の文章は、数字・名前・条件を「◯」で伏せていて、残っていれば数える(公開は妨げない)", () => {
    for (const t of ["service", "notes", "area"] as const) {
      expect(JSON.stringify(defaultProps(t)).includes("◯"), t).toBe(true);
      const left = sampleLeft({ sections: [{ ...newSection(t, "x1") } as LpSection], sample: undefined });
      expect(left.total, t).toBeGreaterThan(0);
    }
  });
  it("「◯」を書き換えたら、数えない", () => {
    const s = make("area", "tags", { lead: "東京都を中心に対応しています。", groups: [{ label: "主な対応エリア", note: "", places: "渋谷区、新宿区" }] });
    expect(sampleLeft({ sections: [s], sample: undefined }).total).toBe(0);
  });
});

describe("AI は事実を変えない(言い回しの欄だけ)", () => {
  it("書き直しの対象は、見出し・要約・説明・本文だけ。名前・札・地名・取引先の名前は含まない", () => {
    expect(Object.keys(SECTION_AI_FIELDS.service)).toEqual(["heading", "lead", "items"]);
    expect(Object.keys(SECTION_AI_FIELDS.notes)).toEqual(["heading", "lead", "items"]);
    expect(Object.keys(SECTION_AI_FIELDS.area)).toEqual(["heading", "lead", "footnote"]);
    expect(Object.keys(SECTION_AI_FIELDS.clients)).toEqual(["heading", "lead", "footnote"]);
    for (const t of NEW_TYPES_C) expect(() => proposalSchema(t)).not.toThrow();
    expect(JSON.stringify(proposalSchema("service"))).not.toMatch(/"tags"|"name"/);
  });
});

/** CSS の中の「大きさ」の条件(@container・@media・@custom-media の、width・height・inline-size・block-size・aspect-ratio)を、構造で取り出す。
 *  `(min-width: 48rem)` の形も、範囲の形 `(width >= 48rem)` `(48rem <= width < 60rem)` も、and で重ねた形も 1 つずつ数える。値は、書かれたとおりの文字列(calc()・var() もそのまま)。 */
function sizeConditions(source: string): { at: string; feature: string; value: string }[] {
  const css = source.replace(/\/\*[\s\S]*?\*\//g, "");
  const out: { at: string; feature: string; value: string }[] = [];
  const FEATURE = /^(?:min-|max-)?(?:device-)?(?:width|height|inline-size|block-size|aspect-ratio)$/;
  for (const m of css.matchAll(/@(media|container|custom-media)\b([^{};]*)[{;]/g)) {
    const at = m[1];
    // 入れ子の括弧は、外側から順に取り出す
    const groups: string[] = [];
    const text = m[2];
    for (let i = 0; i < text.length; i++) {
      if (text[i] !== "(") continue;
      let d = 0;
      let j = i;
      for (; j < text.length; j++) {
        if (text[j] === "(") d++;
        else if (text[j] === ")" && --d === 0) break;
      }
      groups.push(text.slice(i + 1, j));
      i = j;
    }
    for (const g of groups) {
      const colon = g.match(/^\s*([a-z-]+)\s*:\s*([\s\S]+?)\s*$/);
      if (colon && FEATURE.test(colon[1])) {
        out.push({ at, feature: colon[1], value: colon[2] });
        continue;
      }
      // 範囲の形: 名前と値が、< > <= >= = でつながる(値は 1 つか 2 つ)
      const parts = g.split(/\s*(?:<=|>=|<|>|=)\s*/).map((x) => x.trim());
      if (parts.length > 1 && parts.some((x) => FEATURE.test(x))) {
        for (const x of parts) if (!FEATURE.test(x)) out.push({ at, feature: parts.find((y) => FEATURE.test(y)) as string, value: x });
      }
    }
  }
  return out;
}

describe("lp-industry.css: 規則の詳しさ(specificity)は全部 0", () => {
  const css = readFileSync(join(__dirname, "../../ui/lp-industry.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  const preludes = [...css.matchAll(/([^{};]+)\{/g)].map((m) => m[1].trim()).filter((p) => !p.startsWith("@"));
  const splitTop = (s: string) => {
    const out: string[] = [];
    let d = 0;
    let cur = "";
    for (const ch of s) {
      if (ch === "(" || ch === "[") d++;
      if (ch === ")" || ch === "]") d--;
      if (ch === "," && d === 0) {
        out.push(cur.trim());
        cur = "";
      } else cur += ch;
    }
    out.push(cur.trim());
    return out;
  };
  const whole = (sel: string) => {
    if (!sel.startsWith(":where(")) return false;
    let d = 0;
    for (let i = 6; i < sel.length; i++) {
      if (sel[i] === "(") d++;
      else if (sel[i] === ")" && --d === 0) return /^(::[a-z-]+)?$/.test(sel.slice(i + 1));
    }
    return false;
  };
  it("規則が 80 以上ある(正規表現が空振りしていない)", () => {
    expect(preludes.length).toBeGreaterThan(80);
  });
  it("どのセレクタも、全体が 1 つの :where(...)(+ 疑似要素)", () => {
    expect(preludes.flatMap(splitTop).filter((s) => !whole(s))).toEqual([]);
  });
  it("PC への切り替えは 768px(48rem)だけ(@container・@media・@custom-media の、大きさの条件を構造で調べる)。position: fixed は使わない。外部の読み込み(url(http・@import)は無い", () => {
    const conds = sizeConditions(css);
    expect(conds.length, "大きさの条件が 1 つも見つからない(調べ方が空振りしている)").toBeGreaterThan(10);
    expect(conds.filter((c) => c.value !== "48rem").map((c) => `${c.at} ${c.feature}: ${c.value}`)).toEqual([]);
    expect(css).not.toMatch(/position:\s*fixed/);
    expect(css).not.toMatch(/@import|url\(\s*["']?https?:/);
  });
  it("大きさの条件の調べ方そのものが、すり抜けを見つける(@media・範囲の書き方・px・calc・入れ子・名前つきの @container)", () => {
    const bad = (c: string) => sizeConditions(c).filter((x) => x.value !== "48rem");
    expect(bad("@media (min-width: 40rem){a{}}")).toHaveLength(1);
    expect(bad("@media screen and (min-width: 768px){a{}}")).toHaveLength(1);
    expect(bad("@media (width >= 40rem){a{}}")).toHaveLength(1);
    expect(bad("@media (40rem <= width){a{}}")).toHaveLength(1);
    expect(bad("@media (30rem < width < 60rem){a{}}")).toHaveLength(2);
    expect(bad("@container (max-width: 47.999rem){a{}}")).toHaveLength(1);
    expect(bad("@container card (inline-size > 30em){a{}}")).toHaveLength(1);
    expect(bad("@media (min-width: calc(48rem)){a{}}")).toHaveLength(1);
    expect(bad("@media (min-width: var(--w)){a{}}")).toHaveLength(1);
    expect(bad("@custom-media --pc (min-width: 50rem);")).toHaveLength(1);
    expect(bad("a{ @media (min-height: 48rem) and (min-width: 20rem){b{}} }")).toHaveLength(1);
    expect(bad("@media (min-width: 48rem) and (max-width: 60rem){a{}}")).toHaveLength(1);
    // 48rem はよい。大きさ以外の条件(pointer・prefers-*・@supports)は対象外
    expect(bad("@container (min-width: 48rem){a{}} @media (pointer: coarse){a{}} @supports not selector(:has(*)){a{}}")).toEqual([]);
    expect(sizeConditions("@container (min-width: 48rem){a{}}")).toHaveLength(1);
  });
});

describe("PR #20 の修正: 公開ページの出し方(表示の文字列で確かめる)", () => {
  const body = "前日までにご連絡ください。";
  const noteVariants = ["box", "cards", "accordion"] as const;
  for (const v of noteVariants) {
    it(`注意事項(${v}): 重要で、題が空・本文だけの項目にも「重要」の札が出て、本文の前(上)にある`, () => {
      const out = html(make("notes", v, { items: [{ title: "", body, important: true }, { title: "通常", body: "通常のご案内", important: false }] }));
      expect(out.match(/lp-ind-tag-imp/g)).toHaveLength(1);
      expect(out.indexOf("重要</span>")).toBeGreaterThan(-1);
      expect(out.indexOf("重要</span>")).toBeLessThan(out.indexOf(body));
    });
    it(`注意事項(${v}): 重要で題も本文もある項目は札が 1 つ・重要でない項目と、空の項目(重要つき)には出ない`, () => {
      const one = html(make("notes", v, { items: [{ title: "題", body, important: true }, { title: "", body: "", important: true }, { title: "", body, important: false }] }));
      expect(one.match(/lp-ind-tag-imp/g)).toHaveLength(1);
      expect(html(make("notes", v, { items: [{ title: "", body: "", important: true }] })), "全部が空なら、何も出ない").toBe("");
    });
  }
  it("注意事項: 編集画面でも、題が空・本文だけの重要の項目に札が出る(公開と同じ)", () => {
    for (const v of noteVariants) expect(html(make("notes", v, { items: [{ title: "", body, important: true }] }), { editing: true }).match(/lp-ind-tag-imp/g), v).toHaveLength(1);
  });
  it("対応エリア: 長い地名も、全文がそのまま出る(切らない)", () => {
    const place = "神奈川県横浜市青葉区あざみ野";
    for (const v of ["tags", "tiers", "list"]) expect(html(make("area", v, { groups: [{ label: "主な対応エリア", note: "", places: `${place}、${"あ".repeat(30)}` }] })), v).toContain(`>${place}<`);
  });
  it("取引先(種別ごと): 種別のある項目がほかにあるとき、種別なしのグループは最後で、見出し「その他」が付く。種別がひとつも無いときは見出しなし", () => {
    const items = [{ name: "甲", kind: "", logo: null }, { name: "乙", kind: "法人", logo: null }, { name: "丙", kind: "自治体", logo: null }];
    const out = html(make("clients", "kinds", { items }));
    expect(out.indexOf("法人")).toBeLessThan(out.indexOf("自治体"));
    expect(out.indexOf("自治体")).toBeLessThan(out.indexOf(">その他<"));
    expect(out.indexOf(">その他<")).toBeLessThan(out.indexOf("甲"));
    const none = html(make("clients", "kinds", { items: [{ name: "甲", kind: "", logo: null }, { name: "乙", kind: "", logo: null }] }));
    expect(none).not.toContain("その他");
    expect(html(make("clients", "kinds", { items: [{ name: "乙", kind: "法人", logo: null }] }))).not.toContain("その他");
  });
});
