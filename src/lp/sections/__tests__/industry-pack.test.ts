// 段階 2D(前半)で足した 4 種類(サービス一覧 service / 注意事項 notes / 対応エリア area / 取引先 clients)のテスト。
// 登録(4 つのファイル・並び・ヘッダーの名前・AI・追加画面のまとまり)、正規化と上限、地名の区切りの統一、空の項目の扱い、列数、英字ラベルと章の番号、
// 「サンプルのまま」の数え方(見本の「◯」)、AI が事実を変えないこと、lp-industry.css の規則の詳しさ
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, describe, expect, it } from "vitest";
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
 *  `(min-width: 48rem)` の形も、範囲の形 `(width >= 48rem)` `(48rem <= width < 60rem)` も、and・or・not で重ねた形も、括弧の入れ子 `((width >= 40rem))` も、1 つずつ数える。
 *  at-rule の名前・条件の名前・単位は大文字小文字を区別しない(`@MEDIA (MIN-WIDTH: 40REM)` も有効な CSS)。値は、小文字にして空白を詰めた文字列(calc()・var() もそのまま)。
 *  解釈できなかった条件(括弧の対応が取れない・値が空・名前の無い範囲・知らない関数・`\` の入った名前)は、黙って捨てずに、値が「?…」の項目として返す(= 48rem ではないので、検査が落ちる)。
 *  at-rule も、名前で探さずに、`@` を全部ひろって名前(`\` のエスケープも名前の一部)で振り分ける(下の SIZE_AT_RULES・NO_SIZE_AT_RULES)。知らない名前・`\` の入った名前は落とす。 */
type SizeCondition = { at: string; feature: string; value: string };
const SIZE_FEATURE = /^(?:min-|max-)?(?:device-)?(?:width|height|inline-size|block-size|aspect-ratio)$/;
const IDENT = /^-{0,2}[a-z_][a-z0-9_-]*$/;
/** CSS の空白は、半角の空白・タブ・改行(CR・LF・FF)だけ。全角の空白などは空白として読まない(JS の trim・\s は読んでしまう) */
const cssNorm = (x: string) => x.replace(/^[ \t\r\n\f]+|[ \t\r\n\f]+$/g, "").replace(/[ \t\r\n\f]+/g, " ");
/** 条件の中身 g(外側の括弧は外してある)から、大きさの条件を取り出す */
function groupConditions(at: string, g: string, out: SizeCondition[], fns: ReadonlySet<string>): void {
  const unparsed = (why: string): void => {
    out.push({ at, feature: "unparsed", value: `?${why}` });
  };
  // 深さ 0 の位置にある、: 範囲の記号、(、を調べる
  let d = 0;
  let colon = -1;
  let hasParen = false;
  const ops: { i: number; len: number }[] = [];
  for (let i = 0; i < g.length; i++) {
    const c = g[i];
    if (c === "(") {
      if (d === 0) hasParen = true;
      d++;
    } else if (c === ")") d--;
    else if (d === 0) {
      if (c === ":" && colon < 0) colon = i;
      else if (c === "<" || c === ">") {
        const len = g[i + 1] === "=" ? 2 : 1;
        ops.push({ i, len });
        i += len - 1;
      } else if (c === "=") ops.push({ i, len: 1 });
    }
  }
  if (d !== 0) return unparsed(`括弧の対応が取れない: ${g}`);
  if (colon < 0 && ops.length === 0) {
    // 条件の入れ子(and・or・not でつないだ括弧)か、値を取らない条件(hover)
    if (hasParen) return scanConditions(at, g, out, fns);
    const name = cssNorm(g).toLowerCase();
    if (name === "") return unparsed("空の括弧");
    if (SIZE_FEATURE.test(name)) out.push({ at, feature: name, value: "" }); // (width) = 幅が 0 でない
    return;
  }
  if (ops.length === 0) {
    // 名前: 値
    const name = cssNorm(g.slice(0, colon)).toLowerCase();
    const value = cssNorm(g.slice(colon + 1)).toLowerCase();
    if (!IDENT.test(name)) return unparsed(`条件の名前が読めない: ${g}`);
    if (!SIZE_FEATURE.test(name)) return; // pointer・prefers-* など。大きさではない
    if (value === "") return unparsed(`値が空: ${g}`);
    out.push({ at, feature: name, value });
    return;
  }
  // 範囲の形: 名前と値が、< > <= >= = でつながる(値は 1 つか 2 つ)
  if (colon >= 0) return unparsed(`: と範囲の記号が両方ある: ${g}`);
  const parts: string[] = [];
  let from = 0;
  for (const o of ops) {
    parts.push(cssNorm(g.slice(from, o.i)).toLowerCase());
    from = o.i + o.len;
  }
  parts.push(cssNorm(g.slice(from)).toLowerCase());
  if (parts.some((x) => x === "")) return unparsed(`範囲の片側が空: ${g}`);
  const names = parts.filter((x) => IDENT.test(x));
  if (names.length === 0) return unparsed(`範囲に条件の名前が無い: ${g}`);
  const sizeNames = names.filter((x) => SIZE_FEATURE.test(x));
  if (sizeNames.length === 0) return; // resolution など。大きさではない
  const values = parts.filter((x) => !SIZE_FEATURE.test(x));
  if (values.length === 0) return unparsed(`範囲に値が無い: ${g}`);
  for (const v of values) out.push({ at, feature: sizeNames[0], value: v });
}
/** 条件の並び(`screen and (…) or (…)`・`not (…)`)の中の、括弧を 1 つずつ取り出して調べる */
function scanConditions(at: string, text: string, out: SizeCondition[], fns: ReadonlySet<string>): void {
  for (let i = 0; i < text.length; i++) {
    if (text[i] === ")") {
      out.push({ at, feature: "unparsed", value: `?括弧の対応が取れない: ${text}` });
      return;
    }
    if (text[i] !== "(") continue;
    let d = 0;
    let j = i;
    for (; j < text.length; j++) {
      if (text[j] === "(") d++;
      else if (text[j] === ")" && --d === 0) break;
    }
    if (j >= text.length) {
      out.push({ at, feature: "unparsed", value: `?括弧の対応が取れない: ${text}` });
      return;
    }
    // 括弧の直前が名前の文字なら関数(style(…)・scroll-state(…) は大きさの条件ではない。ほかは解釈できない)
    const fn = /([a-z_][a-z0-9_-]*)$/i.exec(text.slice(0, i))?.[1].toLowerCase();
    if (fn !== undefined) {
      if (!fns.has(fn)) out.push({ at, feature: "unparsed", value: `?知らない関数 ${fn}()` });
    } else groupConditions(at, text.slice(i + 1, j), out, fns);
    i = j;
  }
}
/** 大きさの条件を持てる at-rule。条件は必ず検査に通す(import は、`@import url(…) layer(…) supports(…) 条件` の形で、メディア条件を持てる)。 */
const SIZE_AT_RULES: Record<string, ReadonlySet<string>> = {
  media: new Set(["style", "scroll-state"]), // 条件の中の関数は、大きさの条件ではないものだけ通す
  container: new Set(["style", "scroll-state"]),
  "custom-media": new Set(["style", "scroll-state"]),
  import: new Set(["url", "layer", "supports", "src"]),
};
/** 大きさの条件を持てないと分かっている at-rule(lp-industry.css が使っているのは supports だけ)。ここに無い名前の at-rule が足されたら、検査が落ちる = 一覧と検査を見直す。 */
const NO_SIZE_AT_RULES = new Set([
  "supports", "layer", "keyframes", "font-face", "property", "starting-style", "charset", "namespace",
  "page", "counter-style", "font-feature-values", "font-palette-values", "position-try", "view-transition", "scope",
]);
// CSS のコメントと文字列を、文字列を区別して読む前処理(この検査の、コメント・文字列の扱いは全部ここ 1 つ)。
// コメントは空白にする。文字列は "" に、引用符なしの url(…) は url() にする(その中の @media・{・コメントの開き記号に見える文字は、規則でもコメントでもない)。
// 先頭から順に 1 つずつ読むので、文字列の中のコメントの開き・閉じ記号はコメントの境にならず、コメントの中の引用符は文字列の始まりにならない。閉じていないコメント・文字列は、終わりまで。
// keep === "url" のときだけ、url(…) の中身(引用符なしの url(…)・url( の直後の文字列)を残す(外部の読み込みを見つけるため)。
const CSS_TOKEN = /\/\*[\s\S]*?(?:\*\/|$)|"(?:\\[\s\S]|[^"\\\n])*"?|'(?:\\[\s\S]|[^'\\\n])*'?|\burl\(\s*(?!["'\s])[^)]*\)/gi;
function maskCss(source: string, keep: "none" | "url"): string {
  let out = "";
  let last = 0;
  for (const m of source.matchAll(CSS_TOKEN)) {
    const t = m[0];
    out += source.slice(last, m.index);
    last = m.index + t.length;
    if (t.startsWith("/*")) out += " ";
    else if (/^url/i.test(t)) out += keep === "url" ? t : "url()";
    else out += keep === "url" && /\burl\(\s*$/i.test(out) ? t : '""';
  }
  return out + source.slice(last);
}
/** CSS の中の at-rule を全部ひろい、名前で振り分ける: 大きさの条件を持てるもの → 条件を調べる / 持てないと分かっているもの → 対象外 / `\` の入った名前・知らない名前・名前が読めない `@` → 落とす。
 *  引数は、コメントを除く前の生の CSS(コメント・文字列は maskCss が読む)。呼び出し側で先に単純なコメント除去をかけてはいけない: 文字列の中のコメントの開き記号から次の閉じ記号までが消え、あいだの本物の規則が見えなくなる。 */
function sizeConditions(source: string): SizeCondition[] {
  const css = maskCss(source, "none");
  const out: SizeCondition[] = [];
  const NAME = /(?:\\(?:[0-9a-f]{1,6}[ \t\r\n\f]?|[^\r\n\f0-9a-f])|[a-z0-9_-]|[^\x00-\x7f])+/iy;
  for (const m of css.matchAll(/@/g)) {
    const at0 = m.index;
    let bs = 0; // 直前の \ の数が奇数なら、この @ はエスケープされた文字(.a\@b のようなセレクタ)で、at-rule ではない
    for (let k = at0 - 1; k >= 0 && css[k] === "\\"; k--) bs++;
    if (bs % 2 === 1) continue;
    NAME.lastIndex = at0 + 1;
    const nm = NAME.exec(css);
    if (!nm) {
      out.push({ at: "?", feature: "unparsed", value: `?名前が読めない @: ${css.slice(at0, at0 + 24)}` });
      continue;
    }
    const raw = nm[0];
    if (raw.includes("\\")) {
      out.push({ at: raw, feature: "unparsed", value: `?エスケープ(\\)入りの at-rule の名前: @${raw}` });
      continue;
    }
    const at = raw.toLowerCase();
    const fns = SIZE_AT_RULES[at];
    if (fns) {
      const text = /^[^{};]*/.exec(css.slice(at0 + 1 + raw.length))?.[0] ?? "";
      if (text.includes("\\")) {
        out.push({ at, feature: "unparsed", value: `?エスケープ(\\)入りの条件: ${cssNorm(text)}` });
        continue;
      }
      scanConditions(at, text, out, fns);
    } else if (!NO_SIZE_AT_RULES.has(at)) {
      out.push({ at, feature: "unparsed", value: `?知らない at-rule: @${raw}(大きさの条件を持てるか分からない。SIZE_AT_RULES か NO_SIZE_AT_RULES に足して、検査を見直す)` });
    }
  }
  return out;
}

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
/** lp-industry.css の検査をまとめた入口。生の CSS を受け取り、コメント・文字列は maskCss で 1 度だけ読む(検査ごとに別のコメント除去をかけない)。
 *  ファイルの検査(lintIndustryCssFile)も、テスト用の CSS の検査も、この関数を通る。 */
function lintIndustryCss(source: string) {
  const code = maskCss(source, "none");
  const preludes = [...code.matchAll(/([^{};]+)\{/g)].map((m) => m[1].trim()).filter((p) => !p.startsWith("@"));
  return {
    preludes,
    badSelectors: preludes.flatMap(splitTop).filter((s) => !whole(s)),
    sizes: sizeConditions(source),
    fixed: /position\s*:\s*fixed/i.test(code),
    external: /@import|url\(\s*["']?https?:/i.test(maskCss(source, "url")),
  };
}
const lintIndustryCssFile = (path: string) => lintIndustryCss(readFileSync(path, "utf8"));
const INDUSTRY_CSS = join(__dirname, "../../ui/lp-industry.css");

describe("lp-industry.css: 規則の詳しさ(specificity)は全部 0", () => {
  const lint = lintIndustryCssFile(INDUSTRY_CSS);
  it("規則が 80 以上ある(正規表現が空振りしていない)", () => {
    expect(lint.preludes.length).toBeGreaterThan(80);
  });
  it("どのセレクタも、全体が 1 つの :where(...)(+ 疑似要素)", () => {
    expect(lint.badSelectors).toEqual([]);
  });
  it("PC への切り替えは 768px(48rem)だけ(@container・@media・@custom-media の、大きさの条件を構造で調べる)。position: fixed は使わない。外部の読み込み(url(http・@import)は無い", () => {
    expect(lint.sizes.length, "大きさの条件が 1 つも見つからない(調べ方が空振りしている)").toBeGreaterThan(10);
    expect(lint.sizes.filter((c) => c.value !== "48rem").map((c) => `${c.at} ${c.feature}: ${c.value}`)).toEqual([]);
    expect(lint.fixed).toBe(false);
    expect(lint.external).toBe(false);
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
  it("大きさの条件の調べ方: 括弧の入れ子(外側の括弧のあとも、内側まで調べる)", () => {
    const bad = (c: string) => sizeConditions(c).filter((x) => x.value !== "48rem");
    // PR #22 の再レビューで見つかった抜け(どちらも Chromium で有効な CSS)
    expect(bad("@media ((width >= 40rem)){a{}}")).toHaveLength(1);
    expect(bad("@media (((min-width: 40rem))){a{}}")).toHaveLength(1);
    expect(bad("@container ((min-width: 40rem) and (max-width: 60rem)){a{}}")).toHaveLength(2);
    expect(bad("@container ((min-width: 48rem) and (max-width: 60rem)){a{}}")).toHaveLength(1);
    expect(bad("@media ((min-width: 48rem) or ((30rem < width < 60rem) and (hover: hover))){a{}}")).toHaveLength(2);
    expect(bad("@media (pointer: coarse) and ((hover: none) or (min-width: 20rem)){a{}}")).toHaveLength(1);
    expect(bad("@media ((min-width: 48rem)){a{}} @container ((width >= 48rem) and (pointer: fine)){a{}}")).toEqual([]);
    expect(sizeConditions("@media (((min-width: 48rem)))){a{}}").length, "余分な閉じ括弧は解釈できない = 捨てない").toBeGreaterThan(1);
  });
  it("大きさの条件の調べ方: not と、and・or でつないだ形", () => {
    const bad = (c: string) => sizeConditions(c).filter((x) => x.value !== "48rem");
    expect(bad("@media not (min-width: 40rem){a{}}")).toHaveLength(1);
    expect(bad("@media not ((min-width: 40rem)){a{}}")).toHaveLength(1);
    expect(bad("@media (not (min-width: 40rem)){a{}}")).toHaveLength(1);
    expect(bad("@container not (width >= 40rem) and (min-height: 10rem){a{}}")).toHaveLength(2);
    expect(bad("@media not all and (max-width: 20rem){a{}}")).toHaveLength(1);
    expect(bad("@container not (min-width: 48rem){a{}} @media (not (min-width: 48rem)){a{}}")).toEqual([]);
  });
  it("大きさの条件の調べ方: at-rule・条件の名前・単位の大文字小文字は区別しない", () => {
    const bad = (c: string) => sizeConditions(c).filter((x) => x.value !== "48rem");
    expect(bad("@media (MIN-WIDTH: 40rem){a{}}")).toHaveLength(1);
    expect(bad("@MEDIA (min-width: 40rem){a{}}")).toHaveLength(1);
    expect(bad("@Container (Width >= 40REM){a{}}")).toHaveLength(1);
    expect(bad("@CUSTOM-MEDIA --pc (Min-Width: 50rem);")).toHaveLength(1);
    expect(bad("@media ((MAX-WIDTH: 40rem)){a{}}")).toHaveLength(1);
    expect(bad("@media (min-width:  40REM  ){a{}}")).toHaveLength(1);
    // 大文字でも 48rem は 48rem(通る)
    expect(bad("@MEDIA (MIN-WIDTH: 48REM){a{}} @Container (Width >= 48Rem){a{}} @media ((Min-Width : 48rem)){a{}}")).toEqual([]);
    expect(sizeConditions("@MEDIA (MIN-WIDTH: 48REM){a{}}")).toEqual([{ at: "media", feature: "min-width", value: "48rem" }]);
  });
  it("大きさの条件の調べ方: 解釈できない条件は、黙って捨てずに落とす(値が「?」で始まる = 48rem ではない)", () => {
    const bad = (c: string) => sizeConditions(c).filter((x) => x.value !== "48rem");
    expect(bad("@media (min-width: ){a{}}")).toHaveLength(1);
    expect(bad("@media (width >= ){a{}}")).toHaveLength(1);
    expect(bad("@media (< 40rem){a{}}")).toHaveLength(1);
    expect(bad("@media (40rem < 50rem){a{}}")).toHaveLength(1);
    expect(bad("@container (width >= height){a{}}")).toHaveLength(1);
    expect(bad("@media (min-width: 48rem){a{}} @media ((min-width: 48rem){a{}}")).toHaveLength(1);
    expect(bad("@media (min-width: 48rem)) {a{}}")).toHaveLength(1);
    expect(bad("@media ((min-width: 48rem) {a{}}")).toHaveLength(1);
    expect(bad("@media () {a{}}")).toHaveLength(1);
    expect(bad("@media foo(min-width: 40rem){a{}}")).toHaveLength(1);
    expect(bad("@media (min\\-width: 40rem){a{}}")).toHaveLength(1);
    expect(bad("@media (min-width: 48rem; width < 3rem){a{}}").length + bad("@media (width: 48rem < 50rem){a{}}").length).toBeGreaterThan(0);
    for (const c of bad("@media (width >= ){a{}} @media (40rem < 50rem){a{}}")) expect(c.value.startsWith("?")).toBe(true);
    // 大きさでない条件と、style()・scroll-state() は、解釈できる(対象外)ので落とさない
    expect(bad("@media (hover){a{}} @media (resolution >= 2dppx){a{}} @container style(--x: 1){a{}} @container scroll-state(stuck: top){a{}} @media (prefers-reduced-motion: reduce){a{}}")).toEqual([]);
  });
  it("大きさの条件の調べ方: エスケープで書いた at-rule の名前も読み飛ばさない(`@m\\65 dia` は Chromium では @media)", () => {
    const bad = (c: string) => sizeConditions(c).filter((x) => x.value !== "48rem");
    // Code reviewer と QA が見つけた 3 例(どれも 40rem の条件で、有効な CSS)
    expect(bad("@m\\65 dia (min-width: 40rem) { :where(.review-probe) { display:none } }")).toHaveLength(1);
    expect(bad("@cont\\61 iner (width >= 40rem){a{}}")).toHaveLength(1);
    expect(bad("@\\6d edia (min-width: 40rem){a{}}")).toHaveLength(1);
    // 名前の中に \\ があれば、48rem でも落とす(復号しない。「解釈できない」として値が ? で始まる)
    for (const c of ["@m\\65 dia (min-width: 48rem){a{}}", "@\\6d edia (min-width: 48rem){a{}}", "@cont\\61 iner (min-width: 48rem){a{}}", "@M\\65 DIA (MIN-WIDTH: 48rem){a{}}", "@\\000040media (min-width: 48rem){a{}}", "@me\\\ndia (min-width: 48rem){a{}}", "@m\\edia (min-width: 48rem){a{}}"]) {
      const r = bad(c);
      expect(r, c).toHaveLength(1);
      expect(r[0].value.startsWith("?"), c).toBe(true);
    }
    // 名前の後ろの \\ (条件の中)も、解釈できない
    expect(bad("@media (min\\2d width: 48rem){a{}}")).toHaveLength(1);
  });
  it("大きさの条件の調べ方: 知らない at-rule は落ちる。知っている一覧(大きさの条件を持てる規則・持てないと分かっている規則)だけが通る", () => {
    const bad = (c: string) => sizeConditions(c).filter((x) => x.value !== "48rem");
    for (const c of ["@foo (min-width: 40rem){a{}}", "@mediaa (min-width: 48rem){a{}}", "@med ia (min-width: 48rem){a{}}", "@media-x (min-width: 48rem){a{}}", "@media_(min-width: 48rem){a{}}", "@ｍedia (min-width: 48rem){a{}}", "@media　(min-width: 48rem){a{}}", "@ media (min-width: 40rem){a{}}", "a{ color: red } @", "@med/**/ia (min-width: 40rem){a{}}", "@document url(x){a{}}", "@scope-x (.a){b{}}"]) {
      const r = bad(c);
      expect(r.length, c).toBeGreaterThan(0);
      expect(r.every((x) => x.value.startsWith("?")), c).toBe(true);
    }
    expect(bad("@FOO{a{}}")[0].at, "名前は小文字にして返す").toBe("foo");
    // 一覧にある名前(大文字小文字は区別しない)は、条件が無ければ通る
    expect(bad("@supports not selector(:has(*)){a{}} @SUPPORTS (display: grid){a{}} @layer a, b; @layer c{a{}} @keyframes k{from{a:b}to{a:c}} @font-face{font-family:x} @property --x{syntax:'*';inherits:false} @starting-style{a{b:c}} @charset \"utf-8\"; @namespace svg url(http://x); @page{margin:0} @scope (.a) to (.b){c{d:e}}")).toEqual([]);
    // 中に入れた @media は、外側が何であっても調べる
    expect(bad("@supports (display: grid){ @media (min-width: 40rem){a{}} }")).toHaveLength(1);
    expect(bad("@layer x{ @container (min-width: 40rem){a{}} }")).toHaveLength(1);
    expect(bad("a{ b: c; @media (min-width: 40rem){d:e} }")).toHaveLength(1);
    expect(bad("@supports (display: grid){ @container (min-width: 48rem){a{}} }")).toEqual([]);
  });
  it("大きさの条件の調べ方: 条件つきの @import も、条件を調べる(url()・layer()・supports() は読める)", () => {
    const bad = (c: string) => sizeConditions(c).filter((x) => x.value !== "48rem");
    expect(bad('@import "a.css" (min-width: 40rem);')).toHaveLength(1);
    expect(bad("@import url(a.css) screen and (min-width: 40rem);")).toHaveLength(1);
    expect(bad('@import url("a.css") layer(x) supports(display: grid) ((width >= 40rem));')).toHaveLength(1);
    expect(bad("@IMPORT 'a.css' (MIN-WIDTH: 40rem);")).toHaveLength(1);
    expect(bad("@imp\\6frt 'a.css' (min-width: 48rem);")).toHaveLength(1);
    expect(bad("@import foo(1) (min-width: 48rem);"), "知らない関数は解釈できない").toHaveLength(1);
    // 48rem の条件つきは通る。条件なしの @import も、この検査では落とさない(別の検査が @import 自体を禁じる)
    expect(bad('@import "a.css" (min-width: 48rem);')).toEqual([]);
    expect(bad('@import url(a.css) layer(x) supports(display: grid) screen and (MIN-WIDTH: 48REM);')).toEqual([]);
    expect(bad('@import "a.css"; @import url(b.css) layer;')).toEqual([]);
    expect(sizeConditions('@import "a.css" (min-width: 48rem);')).toEqual([{ at: "import", feature: "min-width", value: "48rem" }]);
  });
  it("大きさの条件の調べ方: コメント・改行・タブ・全角の空白・文字列と url() の中の @media に見える文字", () => {
    const bad = (c: string) => sizeConditions(c).filter((x) => x.value !== "48rem");
    // 空白・コメント・改行をはさんでも、条件は見える
    expect(bad("@media\n(min-width:\t40rem){a{}}")).toHaveLength(1);
    expect(bad("@media/* x */(min-width: 40rem){a{}}")).toHaveLength(1);
    expect(bad("@media (/* x */min-width/* y */:/* z */40rem/* w */){a{}}")).toHaveLength(1);
    expect(bad("@media\r\n\f(min-width\n:\n40rem\n){a{}}")).toHaveLength(1);
    expect(bad("/* @media (min-width: 40rem) */ a{}"), "コメントの中は at-rule ではない").toEqual([]);
    expect(bad("/* 閉じていないコメント @media (min-width: 40rem) {a{}}")).toEqual([]);
    expect(bad("@media (min-width: 48rem) /* @media (min-width: 40rem) */ {a{}}")).toEqual([]);
    expect(bad("@media /* 閉じていない (min-width: 40rem) ")).toEqual([]);
    expect(bad("@media (min-width: 48rem){a{}} /* x")).toEqual([]);
    expect(bad("@media /* x */ @ /* y */ (min-width: 48rem){a{}}"), "コメントを空白にしても、@ だけが残る = 読めない").toHaveLength(1);
    // 全角の空白は、CSS の空白ではない(名前の一部・値の一部)。落ちる
    expect(bad("@media\u3000(min-width: 40rem){a{}}")).toHaveLength(1);
    expect(bad("@media\u3000(min-width: 48rem){a{}}")).toHaveLength(1);
    expect(bad("@media (min-width:\u300048rem){a{}}")).toHaveLength(1);
    expect(bad("@media (min-width: 48rem\u3000){a{}}")).toHaveLength(1);
    expect(bad("@media (min-width: 48rem\u00a0){a{}}"), "改行なしの空白も CSS の空白ではない").toHaveLength(1);
    // 文字列・url() の中の @media に見える文字は、at-rule ではない(落とさない・条件の見落としにもならない)
    expect(bad('a{content:"@media (min-width: 40rem)"}')).toEqual([]);
    expect(bad("a{content:'@foo @media (min-width: 40rem)'}")).toEqual([]);
    expect(bad('a{background:url("x@media(min-width:40rem).png")}')).toEqual([]);
    expect(bad("a{background:url(x@media(min-width:40rem).png)}")).toEqual([]);
    expect(bad("a{background:URL( x@foo.png )}")).toEqual([]);
    expect(bad('a[href="@foo"]{b:c}')).toEqual([]);
    expect(bad('a{content:"\\\\"} @media (min-width: 40rem){a{}}'), "文字列の中の \\\\ のあとでも、あとの規則は見える").toHaveLength(1);
    expect(bad('a{content:"\\"@foo"} @media (min-width: 40rem){a{}}'), "\\\" は文字列を閉じない").toHaveLength(1);
    expect(bad('a{content:"x;}{"} @media (min-width: 40rem){a{}}')).toHaveLength(1);
    expect(bad('a{content:"x"}\n@media (min-width: 40rem){a{}}')).toHaveLength(1);
    expect(bad("a{content:\"閉じていない\n} @media (min-width: 40rem){a{}}"), "閉じていない文字列は、行の終わりまで").toHaveLength(1);
    expect(bad('@media (min-width: 40rem){a{content:"@media (min-width: 48rem)"}}')).toHaveLength(1);
    expect(bad('@media (min-width: 48rem){a{content:"@media (min-width: 40rem)"}}')).toEqual([]);
    // セレクタの中のエスケープした @ は at-rule ではない
    expect(bad(".a\\@foo{b:c} .c\\\\@media (min-width: 40rem){d:e}"), "\\\\ のあとの @ はエスケープされていない(.a\\@foo は無視、2 つ目は @media)").toHaveLength(1);
    expect(bad(".a\\@foo{b:c}")).toEqual([]);
    // 48rem の正しい書き方は通る(コメント・改行・タブ・大文字・入れ子)
    expect(bad("@media\n\t(min-width:\t48rem\n){a{}}")).toEqual([]);
    expect(bad("@MEDIA/* x */((MIN-WIDTH: 48REM)) and (pointer: coarse){a{}}")).toEqual([]);
  });
  it("大きさの条件の調べ方: 文字列・url() の中のコメント記号は、コメントの境ではない(あとの本物の規則を見落とさない)", () => {
    const bad = (c: string) => sizeConditions(c).filter((x) => x.value !== "48rem");
    // Code reviewer と QA が見つけた形(Chromium では、この 40rem の規則は本当に効く)
    expect(bad('a{content:"/*"} @media (min-width: 40rem){a{}} /* end */')).toHaveLength(1);
    expect(bad('a{content:"/*" } @media (min-width: 40rem) { a{} } /* end */')).toHaveLength(1);
    expect(bad('a{content:"/*"} @import "x.css" (min-width: 40rem); /* end */')).toHaveLength(1);
    expect(bad('a{content:"/*"} @import url(x.css) screen and (min-width: 40rem); /* end */')).toHaveLength(1);
    // 一重引用符・文字列の中の閉じ記号・url("…")・url(…)
    expect(bad("a{content:'/*'} @media (min-width: 40rem){a{}} /* end */")).toHaveLength(1);
    expect(bad('a{content:"*/"} @media (min-width: 40rem){a{}}')).toHaveLength(1);
    expect(bad('a{content:"/* */"} @media (min-width: 40rem){a{}} /* end */')).toHaveLength(1);
    expect(bad('a{background:url("/*")} @media (min-width: 40rem){a{}} /* end */')).toHaveLength(1);
    expect(bad("a{background:url('/*')} @media (min-width: 40rem){a{}} /* end */")).toHaveLength(1);
    expect(bad("a{background:url(/*)} @media (min-width: 40rem){a{}} /* end */")).toHaveLength(1);
    expect(bad('a{content:"/*"} @media (min-width: 40rem){a{}}'), "あとにコメントが無くても").toHaveLength(1);
    // 逆向き: コメントの中の引用符は、文字列の始まりではない
    expect(bad("/* ' */ @media (min-width: 40rem){a{}} /* ' */")).toHaveLength(1);
    expect(bad('/* " */ @media (min-width: 40rem){a{}} /* " */')).toHaveLength(1);
    // 通る形: 文字列の中の @media、コメントの中だけの 40rem、文字列のあとの 48rem
    expect(bad('a{content:"@media (min-width: 40rem)"}')).toEqual([]);
    expect(bad('a{content:"/*"} /* @media (min-width: 40rem) */ @media (min-width: 48rem){a{}} /* end */')).toEqual([]);
    expect(bad("/* @media (min-width: 40rem) */ @media (min-width: 48rem){a{}}")).toEqual([]);
    expect(bad('a{content:"/*"} @media (min-width: 48rem){a{content:"*/"}} /* end */')).toEqual([]);
    expect(sizeConditions('a{content:"/*"} @media (min-width: 48rem){a{}} /* end */')).toEqual([{ at: "media", feature: "min-width", value: "48rem" }]);
  });
});

describe("lp-industry.css の検査: ファイルを読んで検査する入口(lintIndustryCssFile)も、すり抜けを見つける", () => {
  const dir = mkdtempSync(join(tmpdir(), "lp-industry-css-"));
  afterAll(() => rmSync(dir, { recursive: true, force: true }));
  let n = 0;
  /** 本物の lp-industry.css の末尾に 1 つ足した CSS ファイルを作り、本物の検査と同じ入口(ファイルを読む)で調べる */
  const withTail = (tail: string) => {
    const file = join(dir, `case-${n++}.css`);
    writeFileSync(file, `${readFileSync(INDUSTRY_CSS, "utf8")}\n${tail}\n`);
    const r = lintIndustryCssFile(file);
    return { ...r, badSizes: r.sizes.filter((c) => c.value !== "48rem") };
  };
  it("そのままの lp-industry.css は、全部の検査に通る(足した例との比べ元)", () => {
    const r = withTail("");
    expect({ sel: r.badSelectors, size: r.badSizes, fixed: r.fixed, ext: r.external }).toEqual({ sel: [], size: [], fixed: false, ext: false });
    expect(r.sizes).toHaveLength(lintIndustryCssFile(INDUSTRY_CSS).sizes.length);
  });
  // 足すと、大きさの検査が落ちる例(すべて Chromium で有効な、40rem の規則)
  const sizeBad: [string, string][] = [
    ['文字列 "/*" のあと(後ろに本物のコメント)', 'a{content:"/*" } @media (min-width: 40rem) { :where(.a){b:c} } /* end */'],
    ['文字列 "/*" のあと(コメントなし)', ':where(.a){content:"/*"} @media (min-width: 40rem){:where(.b){c:d}}'],
    ["一重引用符 '/*'", ":where(.a){content:'/*'} @media (min-width: 40rem){:where(.b){c:d}} /* end */"],
    ['文字列の中の */ のあと', ':where(.a){content:"*/"} @media (min-width: 40rem){:where(.b){c:d}} /* end */'],
    ['url("/*")', ':where(.a){background:url("/*")} @media (min-width: 40rem){:where(.b){c:d}} /* end */'],
    ["url('/*')", ":where(.a){background:url('/*')} @media (min-width: 40rem){:where(.b){c:d}} /* end */"],
    ["url(/*)(引用符なし)", ":where(.a){background:url(/*)} @media (min-width: 40rem){:where(.b){c:d}} /* end */"],
    ["コメントの中の引用符のあと", "/* ' */ @media (min-width: 40rem){:where(.a){b:c}} /* ' */"],
    ['文字列 "/*" のあとの @import … (min-width: 40rem)', ':where(.a){content:"/*"} @import "x.css" (min-width: 40rem); /* end */'],
    ['文字列 "/*" のあとの @container', ':where(.a){content:"/*"} @container (width >= 40rem){:where(.b){c:d}} /* end */'],
  ];
  it.each(sizeBad)("落ちる: %s", (_name, tail) => {
    expect(withTail(tail).badSizes.length).toBeGreaterThan(0);
  });
  // 足しても、大きさの検査は通る例
  const sizeOk: [string, string][] = [
    ['文字列の中の "@media (min-width: 40rem)"', ':where(.a){content:"@media (min-width: 40rem)"}'],
    ["コメントの中だけに 40rem がある 48rem の規則", "/* @media (min-width: 40rem) */ @media (min-width: 48rem){:where(.a){b:c}}"],
    ['文字列 "/*" のあとの 48rem の規則(40rem はコメントの中だけ)', ':where(.a){content:"/*"} /* @media (min-width: 40rem) */ @media (min-width: 48rem){:where(.b){c:d}} /* end */'],
    ["文字列の中の */ と、48rem の規則", ':where(.a){content:"*/"} @media (min-width: 48rem){:where(.b){c:d}}'],
  ];
  it.each(sizeOk)("通る: %s", (_name, tail) => {
    const r = withTail(tail);
    expect({ size: r.badSizes, sel: r.badSelectors }).toEqual({ size: [], sel: [] });
  });
  // 同じ前処理を通る、ほかの検査(position: fixed・@import・外部の url・セレクタ)
  it('文字列 "/*" のあとに書いた position: fixed・外部の url・@import・:where でないセレクタも見つける', () => {
    const tail = (rule: string) => `:where(.a){content:"/*"} ${rule} /* end */`;
    expect(withTail(tail(":where(.f){position:fixed}")).fixed).toBe(true);
    expect(withTail(tail(":where(.f){position:/* x */fixed}")).fixed).toBe(true);
    expect(withTail(tail(":where(.f){background:url(https://example.com/a.png)}")).external).toBe(true);
    expect(withTail(tail(':where(.f){background:url("https://example.com/a.png")}')).external).toBe(true);
    expect(withTail(tail('@import "x.css";')).external).toBe(true);
    expect(withTail(tail(".bad{color:red}")).badSelectors).toEqual([".bad"]);
    expect(withTail(tail(":where(.f){color:red}")).badSelectors).toEqual([]);
  });
  it("文字列の中の position: fixed・url(https:・@import・セレクタの {} は、規則ではないので落とさない", () => {
    const r = withTail(':where(.a){content:"position: fixed; url(https://x) @import"} :where([data-x="{a}"]){b:c}');
    expect({ fixed: r.fixed, ext: r.external, sel: r.badSelectors, size: r.badSizes }).toEqual({ fixed: false, ext: false, sel: [], size: [] });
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
