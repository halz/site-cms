// 余白と帯のリズム(P6a。core/rhythm.ts): 内容の量の数え方・短い/通常/長い・帯の割り当て(参考実装 assignBands と同じ入出力)・ページ全体の計画
import { describe, expect, it } from "vitest";
import { accentCard, contrast, finalizePalette, mix } from "../color";
import { LP_SECTIONS, LP_SECTION_TYPES, type LpSection, newSection } from "../doc";
import { assignBands, BAND_MIN_PLAIN, ownColor, planRhythm, plainLength, sectionMetrics, sizeOf, type LpSize } from "../rhythm";
import { LP_PRESET_IDS, LP_STYLE_IDS, presetBase, styledColors } from "../style";
import { ALL_COLORS } from "./colors";
import { ALL_CASES, EMPTY_DATA, FULL_DATA, richSection } from "./fixtures";

const sec = (type: LpSection["type"], id: string, patch: Partial<LpSection> = {}, props: Record<string, unknown> = {}): LpSection => {
  const s = newSection(type, id);
  return { ...s, ...patch, props: { ...s.props, ...props } } as LpSection;
};
const text = (n: number) => "あ".repeat(n);

describe("sizeOf: 短い・通常・長い(仕様 3.1 の表)", () => {
  const base = { items: 0, chars: 0, media: false, table: false };
  it.each<[string, Partial<typeof base>, LpSize]>([
    ["項目 3・本文 160 字・写真も表も無い = 短い(境界を含む)", { items: 3, chars: 160 }, "s"],
    ["項目 4 = 通常", { items: 4 }, "m"],
    ["本文 161 字 = 通常", { chars: 161 }, "m"],
    ["写真がある = 通常(短くならない)", { items: 1, media: true }, "m"],
    ["表がある = 通常", { items: 2, table: true }, "m"],
    ["項目 5 = 通常", { items: 5 }, "m"],
    ["項目 6 = 長い", { items: 6 }, "l"],
    // 判定の順: sizeOf は「項目 6 個以上」を先に見て、次に「表・メニューは 8 行以上」を見る(rhythm.ts の sizeOf)。
    // 表の行の数も項目の数(items)なので、表の行が 6 以上なら、8 行に届かなくても先の条件で長くなる。
    ["表の行が 5 = 通常(項目 6 にも 8 行にも届かない)", { items: 5, table: true }, "m"],
    ["表の行が 6 = 長い(項目 6 個以上が先に当たる。8 行の条件は見ない)", { items: 6, table: true }, "l"],
    ["表の行が 7 = 長い(項目 6 個以上が先に当たる。8 行に届かなくても長い)", { items: 7, table: true }, "l"],
    ["表の行が 8 = 長い(両方の条件を満たす)", { items: 8, table: true }, "l"],
    ["項目 0・本文 0 = 短い", {}, "s"],
  ])("%s", (_n, patch, want) => {
    expect(sizeOf({ ...base, ...patch })).toBe(want);
  });
});

describe("plainLength: 太字・リンクの記号は数えない", () => {
  it("見える文字だけ数える(前後の空白は数えない)", () => {
    expect(plainLength("ふつうの文")).toBe(5);
    expect(plainLength("  ふつう  ")).toBe(3);
    expect(plainLength("**太字**です")).toBe(plainLength("太字です"));
    expect(plainLength("")).toBe(0);
  });
});

describe("sectionMetrics: 28 種類の数え方", () => {
  it("28 種類すべてに数え方がある(表に漏れが無い)", () => {
    expect(LP_SECTION_TYPES).toHaveLength(28);
    for (const type of LP_SECTION_TYPES) expect(() => sectionMetrics(richSection(type, LP_SECTIONS[type].variants[0].id, "x"), FULL_DATA), type).not.toThrow();
  });

  it("全種類 × 全デザイン案を、連携のあるお店と何も無いお店の両方で数えられる(負の数・NaN が出ない)", () => {
    for (const data of [FULL_DATA, EMPTY_DATA]) {
      for (const { type, variant } of ALL_CASES) {
        const m = sectionMetrics(richSection(type, variant, "x"), data);
        expect(Number.isInteger(m.items) && m.items >= 0, `${type}/${variant}`).toBe(true);
        expect(Number.isInteger(m.chars) && m.chars >= 0, `${type}/${variant}`).toBe(true);
      }
    }
  });

  it("concept: 本文の字数 + 写真(写真つきの案)", () => {
    expect(sectionMetrics(sec("concept", "a", { variant: "center" }, { body: text(160) }), EMPTY_DATA)).toMatchObject({ rendered: true, items: 0, chars: 160, media: false });
    expect(sectionMetrics(sec("concept", "a", { variant: "photo" }, { body: text(10) }), EMPTY_DATA).media).toBe(true);
  });

  it("reasons: 見出しも本文も空の項目は数えず、本文の合計を数える。全部空なら出ない(rendered = false)", () => {
    const items = [{ title: "A", body: text(50) }, { title: "", body: "" }, { title: "", body: text(30) }];
    expect(sectionMetrics(sec("reasons", "a", {}, { items }), EMPTY_DATA)).toMatchObject({ items: 2, chars: 80 });
    expect(sectionMetrics(sec("reasons", "a", {}, { items: [{ title: "", body: "" }] }), EMPTY_DATA).rendered).toBe(false);
  });

  it("本文の太字・リンクの記号は、字数に数えない", () => {
    const body = "**" + text(100) + "**" + text(60);
    expect(sectionMetrics(sec("concept", "a", {}, { body }), EMPTY_DATA).chars).toBe(160);
  });

  it("voices: 空の声は数えない。faq: 開いて読むは質問だけ・すべて表示は答えも数える", () => {
    expect(sectionMetrics(sec("voices", "a", {}, { items: [{ text: "あ", name: "", attribute: "" }, { text: "", name: "x", attribute: "" }] }), EMPTY_DATA).items).toBe(1);
    const items = [{ q: "いつ?", a: text(100) }, { q: "どこ?", a: text(100) }];
    expect(sectionMetrics(sec("faq", "a", { variant: "accordion" }, { items }), EMPTY_DATA)).toMatchObject({ items: 2, chars: 6 });
    expect(sectionMetrics(sec("faq", "a", { variant: "list" }, { items }), EMPTY_DATA)).toMatchObject({ items: 2, chars: 206 });
  });

  it("menu: メニューの数(非表示を除く)・表(一覧表・2 列)/ カードは表ではない", () => {
    const list = sectionMetrics(sec("menu", "a", { variant: "list" }, { hiddenMenuIds: [1] }), FULL_DATA);
    expect(list).toMatchObject({ items: 3, table: true });
    expect(sectionMetrics(sec("menu", "a", { variant: "cards" }, {}), FULL_DATA)).toMatchObject({ items: 4, table: false });
    expect(sectionMetrics(sec("menu", "a", {}, {}), EMPTY_DATA)).toMatchObject({ items: 0, table: false });
  });

  it("staff: 登録されたスタッフ(非表示を除く)・写真があれば写真あり。1 人もいなければ出ない", () => {
    expect(sectionMetrics(sec("staff", "a", {}, { members: [{ staffId: 1, hidden: true, photo: null, bio: "" }] }), FULL_DATA)).toMatchObject({ items: 2, media: false });
    expect(sectionMetrics(sec("staff", "a", {}, { members: [{ staffId: 1, hidden: false, photo: "/site-assets/x", bio: text(20) }] }), FULL_DATA)).toMatchObject({ items: 3, media: true, chars: 20 });
    expect(sectionMetrics(sec("staff", "a", {}, {}), EMPTY_DATA).rendered).toBe(false);
  });

  it("gallery・instagram・reviews・map: 写真・地図は media / 空なら出ない", () => {
    expect(sectionMetrics(sec("gallery", "a", {}, { images: [{ src: "/a", caption: "" }] }), EMPTY_DATA)).toMatchObject({ items: 1, media: true });
    expect(sectionMetrics(sec("gallery", "a", {}, { images: [] }), EMPTY_DATA).rendered).toBe(false);
    expect(sectionMetrics(sec("instagram", "a", {}, { count: 6 }), FULL_DATA)).toMatchObject({ items: 6, media: true });
    expect(sectionMetrics(sec("instagram", "a", {}, {}), EMPTY_DATA).rendered).toBe(false);
    expect(sectionMetrics(sec("reviews", "a", {}, { count: 3, sort: "recent" }), FULL_DATA)).toMatchObject({ items: 3, media: false });
    expect(sectionMetrics(sec("reviews", "a", {}, {}), EMPTY_DATA).rendered).toBe(false);
    expect(sectionMetrics(sec("map", "a", {}, {}), FULL_DATA)).toMatchObject({ items: 1, media: true });
    expect(sectionMetrics(sec("map", "a", {}, {}), EMPTY_DATA).rendered).toBe(false);
  });

  it("price・info・access: 表。行の数は、品名のある行(価格が空でも数える。表示と同じ)/ 値のある行(+ 店舗情報の行)/ 住所・電話・営業時間・定休日", () => {
    const rows = (n: number) => Array.from({ length: n }, (_, i) => ({ name: `品${i}`, price: `¥${i}00`, from: false, unit: "", duration: "", desc: "", tag: "", photo: null }));
    const p = sectionMetrics(sec("price", "a", {}, { categories: [{ name: "A", note: "", rows: [...rows(5), { ...rows(1)[0], price: "" }, { ...rows(1)[0], name: "" }] }, { name: "B", note: "", rows: rows(3) }] }), EMPTY_DATA);
    // 品名があれば価格が空の行も数える(6 + 3 = 9)。品名が空の行(価格だけ)は表示されないので数えない
    expect(p).toMatchObject({ items: 9, table: true });
    expect(sizeOf(p)).toBe("l");
    expect(sectionMetrics(sec("info", "a", {}, { shopRows: false, rows: [{ label: "a", value: "b", kind: "text" }, { label: "c", value: "", kind: "text" }] }), EMPTY_DATA)).toMatchObject({ items: 1, table: true });
    // 店舗情報: 営業時間はいつも出る(1 行)+ 住所・電話・定休日
    expect(sectionMetrics(sec("info", "a", {}, { shopRows: true, rows: [] }), EMPTY_DATA).items).toBe(1);
    expect(sectionMetrics(sec("info", "a", {}, { shopRows: true, rows: [] }), FULL_DATA).items).toBe(4);
    expect(sectionMetrics(sec("access", "a", {}, { showHours: true, showMap: false }), FULL_DATA)).toMatchObject({ items: 4, media: false, table: true });
    expect(sectionMetrics(sec("access", "a", {}, { showHours: true, showMap: true }), FULL_DATA).media).toBe(true);
  });

  it("info・access: 電話の行は、全角の電話でも半角の電話と同じ数(公開ページに電話の行が出るかと同じ見方)", () => {
    const withPhone = (phone: string) => ({ ...FULL_DATA, shop: { ...FULL_DATA.shop, phone } });
    const info = sec("info", "a", {}, { shopRows: true, rows: [] });
    const access = sec("access", "a", {}, { showHours: true, showMap: false });
    for (const [half, full] of [["03-1234-5678", "０３−１２３４−５６７８"], ["03-1234-5678", "０３−１２３４−５６７８（受付 １０ 時〜）"], ["03-1234-5678", "03—1234—5678"], ["+81 3-1234-5678", "＋８１ ３−１２３４−５６７８"]]) {
      expect(sectionMetrics(info, withPhone(full)).items, full).toBe(sectionMetrics(info, withPhone(half)).items);
      expect(sectionMetrics(access, withPhone(full)).items, full).toBe(sectionMetrics(access, withPhone(half)).items);
    }
    // 電話の行は 1 行ぶん(電話が無い店より 1 多い)
    expect(sectionMetrics(info, withPhone("０３−１２３４−５６７８")).items).toBe(sectionMetrics(info, withPhone("")).items + 1);
    expect(sectionMetrics(access, withPhone("０３−１２３４−５６７８")).items).toBe(sectionMetrics(access, withPhone("")).items + 1);
    // 番号として読めない電話(全角の数字だけの文)は、電話の行が出ない = 数えない
    expect(sectionMetrics(info, withPhone("受付 １０ 時〜")).items).toBe(sectionMetrics(info, withPhone("")).items);
  });

  it("stats・flow・people: 空の項目は数えない。補足・説明・紹介の文字を数える", () => {
    const items = [{ value: "3", unit: "年", label: "a", caption: text(20) }, { value: "", unit: "", label: "x", caption: text(99) }];
    expect(sectionMetrics(sec("stats", "a", {}, { items }), EMPTY_DATA)).toMatchObject({ items: 1, chars: 20 });
    expect(sectionMetrics(sec("flow", "a", { variant: "photo" }, { steps: [{ title: "a", body: text(10), duration: "", image: "/x" }] }), EMPTY_DATA)).toMatchObject({ items: 1, chars: 10, media: true });
    const person = { name: "山田", role: "", bio: text(10), facts: [text(5), ""], photo: null, links: [] };
    expect(sectionMetrics(sec("people", "a", {}, { items: [person, { ...person, name: "" }] }), EMPTY_DATA)).toMatchObject({ items: 1, chars: 15, media: false });
  });

  it("news・contact・campaign・cta: 出るお知らせ(件数の上限・古いものは除く)/ 使える連絡手段 / プロモーション", () => {
    const items = Array.from({ length: 7 }, (_, i) => ({ date: `2026-03-0${i + 1}`, title: `t${i}`, body: "", tag: "", url: "", image: null }));
    expect(sectionMetrics(sec("news", "a", { variant: "list" }, { limit: 5, items }), FULL_DATA).items).toBe(5);
    expect(sectionMetrics(sec("news", "a", { variant: "cards" }, { limit: 5, items }), FULL_DATA).items).toBe(4);
    expect(sectionMetrics(sec("news", "a", {}, { items: [] }), EMPTY_DATA).rendered).toBe(false);
    expect(sectionMetrics(sec("news", "a", {}, { items: [] }), FULL_DATA)).toMatchObject({ rendered: true, items: 1 }); // Instagram の誘導の帯
    const methods = [{ ref: "line1", label: "", note: "", primary: true }, { ref: "none", label: "", note: "", primary: false }];
    expect(sectionMetrics(sec("contact", "a", {}, { methods }), FULL_DATA).items).toBe(1);
    expect(sectionMetrics(sec("contact", "a", {}, { methods }), EMPTY_DATA).rendered).toBe(false);
    expect(sectionMetrics(sec("campaign", "a", { variant: "card" }, { body: text(30) }), FULL_DATA)).toMatchObject({ items: 2, chars: 30 });
    expect(sectionMetrics(sec("cta", "a", {}, { body: text(40) }), EMPTY_DATA)).toMatchObject({ items: 0, chars: 40 });
  });
});

describe("ownColor: 自分の色を持つセクション", () => {
  it("メインビジュアル・色の帯のキャンペーン・色の帯の予約ボタン・数字の色の帯 / 写真の上", () => {
    expect(ownColor(sec("hero", "a", { variant: "center" }))).toBe("hero");
    expect(ownColor(sec("hero", "a", { variant: "photo" }))).toBe("hero");
    expect(ownColor(sec("campaign", "a", { variant: "banner" }))).toBe("accent");
    expect(ownColor(sec("campaign", "a", { variant: "card" }))).toBeNull();
    expect(ownColor(sec("cta", "a", { variant: "band" }))).toBe("accent");
    expect(ownColor(sec("cta", "a", { variant: "card" }))).toBeNull();
    expect(ownColor(sec("stats", "a", { variant: "band" }))).toBe("accent");
    expect(ownColor(sec("stats", "a", { variant: "photo" }))).toBe("accent");
    expect(ownColor(sec("stats", "a", { variant: "row" }))).toBeNull();
    expect(ownColor(sec("concept", "a"))).toBeNull();
  });
});

/** 参考実装(design/reference/build-samples.mjs の assignBands)をそのまま写したもの */
type RefSec = { own?: string | null; size: string; band?: string; merge?: boolean };
function referenceAssignBands(secs: RefSec[]): RefSec[] {
  let prev: string | null | undefined = null;
  let prevPlainSize: string | null = null;
  for (const s of secs) {
    if (s.own) {
      s.band = s.own;
      prev = s.own;
      prevPlainSize = null;
      continue;
    }
    const alt: string = prev === "a" ? "b" : "a";
    if (prev && ["a", "b"].includes(prev) && s.size === "s" && prevPlainSize === "s") {
      s.band = prev;
      s.merge = true;
    } else s.band = alt;
    prev = s.band;
    prevPlainSize = s.size;
  }
  return secs;
}

describe("assignBands: 3.3 の規則(参考実装と同じ入出力)", () => {
  const run = (xs: (LpSize | "own")[]) => assignBands(xs.map((x) => ({ own: x === "own" ? "accent" : null, size: x === "own" ? ("m" as LpSize) : x }))).map((s) => `${s.band}${s.merge ? "+" : ""}`);

  it("1・2: 普通のセクションは a・b を交互に。最初は a", () => {
    expect(run(["m", "m", "m", "m"])).toEqual(["a", "b", "a", "b"]);
  });
  it("1: 自分の色のセクションは対象外。その直後は a から", () => {
    expect(run(["m", "own", "m", "m"])).toEqual(["a", "accent", "a", "b"]);
    expect(run(["m", "m", "own", "m"])).toEqual(["a", "b", "accent", "a"]);
    expect(run(["own", "m", "m"])).toEqual(["accent", "a", "b"]);
  });
  it("3: 短いセクションが 2 つ続くと、同じ色にまとめる(2 つ目が merge)。3 つ続くときは、3 つ目は反対の色", () => {
    expect(run(["m", "s", "s", "m"])).toEqual(["a", "b", "b+", "a"]);
    expect(run(["s", "s", "s", "s"])).toEqual(["a", "a+", "b", "b+"]);
  });
  it("3: 間に自分の色のセクションが入ると、まとめない(直前の短いセクションの記憶を消す)", () => {
    expect(run(["s", "own", "s", "s"])).toEqual(["a", "accent", "a", "a+"]);
  });
  it("4: 同じ色の普通のセクションが 3 つ続かない(どんな並びでも、まとめは 2 つまで)", () => {
    const sizes: LpSize[] = ["s", "m", "l"];
    let seed = 7;
    const rnd = (n: number) => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) % n);
    for (let t = 0; t < 300; t++) {
      const xs = Array.from({ length: 2 + rnd(12) }, () => (rnd(5) === 0 ? ("own" as const) : sizes[rnd(3)]));
      const got = run(xs);
      for (let i = 2; i < got.length; i++) {
        const k = got.slice(i - 2, i + 1).map((b) => b.replace("+", ""));
        expect(k[0] === k[1] && k[1] === k[2] && ["a", "b"].includes(k[0]), `${xs.join(",")} → ${got.join(",")}`).toBe(false);
      }
    }
  });
  it("参考実装との違い: 短いセクションが 3 つ以上続くとき、参考実装は全部まとめる(同じ色が 3 つ続く)。ここでは 2 つまで", () => {
    const four = [{ own: null, size: "s" }, { own: null, size: "s" }, { own: null, size: "s" }, { own: null, size: "s" }];
    expect(referenceAssignBands(structuredClone(four)).map((s) => s.band)).toEqual(["a", "a", "a", "a"]);
    expect(run(["s", "s", "s", "s"])).toEqual(["a", "a+", "b", "b+"]);
  });
  it("参考実装と同じ出力(短いセクションが 3 つ以上続かない、ランダムな並び 500 通り)", () => {
    let seed = 99;
    const rnd = (n: number) => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) % n);
    for (let t = 0; t < 500; t++) {
      const mk = () => Array.from({ length: 1 + rnd(14) }, () => ({ own: rnd(4) === 0 ? "accent" : null, size: ["s", "m", "l"][rnd(3)] }));
      const input = mk();
      if (input.some((_, i) => i >= 2 && [0, 1, 2].every((k) => input[i - k].size === "s" && !input[i - k].own))) continue;
      const want = referenceAssignBands(structuredClone(input));
      const got = assignBands(structuredClone(input) as { own: string | null; size: LpSize }[]);
      expect(got.map((s) => [s.band, s.merge ?? false])).toEqual(want.map((s) => [s.band, s.merge ?? false]));
    }
  });
});

describe("planRhythm: ページの上から決める", () => {
  const long = (id: string) => sec("faq", id, { variant: "list" }, { items: Array.from({ length: 6 }, (_, i) => ({ q: `q${i}`, a: "a" })) });
  const short = (id: string) => sec("concept", id, { variant: "center" }, { body: "短い" });
  const hero = (id = "h") => sec("hero", id, { variant: "center" });

  it("普通のセクションが 4 つ以上: a・b を交互に。自分の色のメインビジュアルには帯が付かない", () => {
    const p = planRhythm([hero(), long("a"), long("b"), long("c"), long("d")], FULL_DATA);
    expect(p.get("h")).toEqual({ size: "m", counts: [0], merge: false, compact: false }); // band のキーが無い
    expect([...p.values()].slice(1).map((r) => r.band)).toEqual(["a", "b", "a", "b"]);
    expect(BAND_MIN_PLAIN).toBe(4);
  });

  it("普通のセクションが 3 つ以下: 割り当てを止める(全部 a。まとめもしない)", () => {
    const p = planRhythm([hero(), short("a"), short("b"), short("c")], FULL_DATA);
    expect([...p.values()].slice(1).map((r) => [r.band, r.merge])).toEqual([["a", false], ["a", false], ["a", false]]);
  });

  it("パララックス: 帯を付けない(余白の判定は付く)", () => {
    const p = planRhythm([hero(), long("a"), long("b"), long("c"), long("d")], FULL_DATA, { parallax: true });
    expect([...p.values()].every((r) => r.band === undefined)).toBe(true);
    expect(p.get("a")?.size).toBe("l");
  });

  it("短いセクションが続くと、2 つ目が merge・同じ帯。メインビジュアルの直後の数字は compact", () => {
    const stats = sec("stats", "n", { variant: "row" }, { items: [{ value: "1", unit: "", label: "a", caption: "" }, { value: "2", unit: "", label: "b", caption: "" }] });
    const p = planRhythm([hero(), stats, short("c"), short("d"), long("e"), long("f")], FULL_DATA);
    expect(p.get("n")).toMatchObject({ compact: true, size: "s", band: "a" });
    expect(p.get("c")).toMatchObject({ band: "a", merge: true });
    expect(p.get("d")).toMatchObject({ band: "b", merge: false }); // 3 つ目の短いセクションは、まとめない(反対の色)
  });

  it("非表示のセクション・何も出ないセクションは、判定に入らず、隣の判定も変えない", () => {
    const hidden = { ...long("x"), hidden: true } as LpSection;
    const empty = sec("gallery", "g", {}, { images: [] });
    const a = planRhythm([hero(), long("a"), hidden, empty, long("b"), long("c"), long("d")], FULL_DATA);
    const b = planRhythm([hero(), long("a"), long("b"), long("c"), long("d")], FULL_DATA);
    expect(a.has("x")).toBe(false);
    expect(a.has("g")).toBe(false);
    expect([...a.entries()]).toEqual([...b.entries()]);
  });

  it("メインビジュアルとの間に非表示のセクションがあっても、数字は compact", () => {
    const stats = sec("stats", "n", { variant: "row" }, { items: [{ value: "1", unit: "", label: "a", caption: "" }] });
    expect(planRhythm([hero(), { ...short("x"), hidden: true } as LpSection, stats], FULL_DATA).get("n")?.compact).toBe(true);
    // メインビジュアルの次が普通のセクションなら、数字は compact ではない
    expect(planRhythm([hero(), short("x"), stats], FULL_DATA).get("n")?.compact).toBe(false);
  });

  it("sizes: 判定を固定する(編集画面で文字を打つ間)。固定した区分で、余白・帯・まとめを決める。固定していないセクションは、数え直す", () => {
    const doc = [hero(), short("a"), short("b"), long("c"), long("d"), long("e")];
    const grown = sec("concept", "b", { variant: "center" }, { body: "あ".repeat(200) }); // b が 160 字を超えた
    const live = planRhythm([hero(), short("a"), grown, long("c"), long("d"), long("e")], FULL_DATA);
    expect(live.get("b")).toMatchObject({ size: "m", merge: false, band: "b" });
    const frozen = planRhythm([hero(), short("a"), grown, long("c"), long("d"), long("e")], FULL_DATA, { sizes: new Map([["a", "s"], ["b", "s"]]) });
    expect(frozen).toEqual(planRhythm(doc, FULL_DATA)); // 打つ前と同じ
    expect(frozen.get("b")).toMatchObject({ size: "s", merge: true, band: "a" });
  });

  it("同じ入力は同じ結果(保存する値は無い)", () => {
    const doc = [hero(), long("a"), short("b"), short("c"), long("d")];
    expect([...planRhythm(doc, FULL_DATA)]).toEqual([...planRhythm(doc, FULL_DATA)]);
  });
});

describe("帯 × カードの色の組み合わせは、文字・補助文字・リンク・ボタンが 4.5:1 以上(5 スタイル × プリセット 8 色 + お店の色)", () => {
  // 帯 a(地の色)の上のカードは面の色 / 帯 b(面の色)の上のカードは地の色 / 色の帯(accent)の上のカードは accent-card(文字は accentFg)
  it.each(LP_STYLE_IDS)("%s", (style) => {
    let n = 0;
    for (const color of [...ALL_COLORS, ...LP_PRESET_IDS.map((id) => ({ kind: "preset" as const, id }))]) {
      const c = styledColors(style, color);
      const label = `${style} ${JSON.stringify(color)}`;
      for (const [band, card] of [[c.bg, c.surface], [c.surface, c.bg]] as const) {
        for (const ground of [band, card]) {
          expect(contrast(c.fg, ground), `${label} 本文`).toBeGreaterThanOrEqual(4.5);
          expect(contrast(c.muted, ground), `${label} 補助文字`).toBeGreaterThanOrEqual(4.5);
          expect(contrast(c.accentText, ground), `${label} リンク・強調の文字`).toBeGreaterThanOrEqual(4.5);
        }
        n++;
      }
      // ボタン: 強調色の地に accentFg。色の帯の上のボタンは、帯の色の上に accentFg の地・accent の文字(逆にした形)
      expect(contrast(c.accentFg, c.accent), `${label} ボタン`).toBeGreaterThanOrEqual(4.5);
      expect(contrast(c.accentFg, accentCard(c)), `${label} 色の帯の上のカード`).toBeGreaterThanOrEqual(4.5);
      // 反転の帯(inv): 地は fg、文字は bg。カードは両者を 10% 混ぜた色
      expect(contrast(c.bg, mix(c.fg, c.bg, 0.1)), `${label} 反転の帯の上のカード`).toBeGreaterThanOrEqual(4.5);
      expect(finalizePalette(presetBase("linen")).bg).toBeTruthy();
    }
    expect(n).toBe(2 * (40 + 8));
  });
});

describe("文字数の数え方: 装飾できない文章は、書いたとおりの文字数(太字・リンクの記号を除かない)", () => {
  // 「**」で挟んだ文章は、太字を使える欄なら記号が消えて短くなる。装飾できない欄では、記号も画面にそのまま出るので、そのまま数える。
  // 160 字ちょうど = 短い(境界を含む)、161 字 = 通常、で、表示と判定が食い違わない
  const bold = (n: number) => `**${"あ".repeat(n - 4)}**`; // 見える長さ n(記号を含む)
  const chars = (s: LpSection) => sectionMetrics(s, FULL_DATA).chars;
  const size = (s: LpSection) => sizeOf(sectionMetrics(s, FULL_DATA));
  const faq = (q: string, a: string, variant = "list") => sec("faq", "f", { variant }, { items: [{ q, a }] });

  it("よくある質問: 質問は通常の文字数・答えは装飾を除いた文字数。境界 160 / 161", () => {
    expect(chars(faq(bold(10), ""))).toBe(10); // 質問の ** は数える
    expect(chars(faq("質問", bold(10)))).toBe(2 + 6); // 答えの ** は数えない(太字を使える欄)
    expect(chars(faq(bold(10), bold(10)))).toBe(10 + 6);
    expect(size(faq(bold(160), ""))).toBe("s");
    expect(size(faq(bold(161), ""))).toBe("m");
    expect(size(faq("質問", bold(160 - 2 + 4)))).toBe("s"); // 答えは 2 + 156 = 158 字
    expect(size(faq("あ", `${"あ".repeat(158)}**あ**`))).toBe("s"); // 質問 1 + 答え(記号を除いて)159 = 160
    expect(size(faq("あ", `${"あ".repeat(159)}**あ**`))).toBe("m"); // 質問 1 + 答え 160 = 161
  });

  it("よくある質問(開いて読む): 閉じた状態で見える質問だけ。質問の記号は数える", () => {
    expect(chars(faq(bold(10), "答え", "accordion"))).toBe(10);
    expect(size(faq(bold(160), "答え".repeat(100), "accordion"))).toBe("s");
    expect(size(faq(bold(161), "", "accordion"))).toBe("m");
  });

  it("装飾できない欄(スタッフの紹介文・口コミの本文・数字の補足・人の札)も、そのまま数える", () => {
    const withBold = (n: number) => bold(n);
    const staff = (bio: string) => sectionMetrics(sec("staff", "s", {}, { members: [{ staffId: 1, hidden: false, photo: null, bio }] }), FULL_DATA).chars;
    expect(staff(withBold(10))).toBe(10);
    const stats = (caption: string) => sectionMetrics(sec("stats", "s", { variant: "row" }, { items: [{ value: "1", unit: "", label: "a", caption }] }), FULL_DATA).chars;
    expect(stats(withBold(10))).toBe(10);
    const people = (facts: string[], bio = "") => sectionMetrics(sec("people", "p", {}, { items: [{ name: "山田", role: "", bio, facts, photo: null }] }), FULL_DATA).chars;
    expect(people([withBold(10)])).toBe(10);
    expect(people([], withBold(10))).toBe(6); // 紹介文(bio)は太字を使える欄: 記号は数えない
    const reviewsData = { ...FULL_DATA, googleReviews: { ...FULL_DATA.googleReviews!, items: [{ ...FULL_DATA.googleReviews!.items[0], text: withBold(10) }] } };
    expect(sectionMetrics(sec("reviews", "r", {}, { count: 3, sort: "recent" }), reviewsData).chars).toBe(10);
  });

  it("太字・リンクを使える欄(コンセプトの本文・理由の本文・お客様の声)は、これまでどおり記号を除く", () => {
    expect(chars(sec("concept", "c", {}, { body: bold(10) }))).toBe(6);
    expect(chars(sec("reasons", "r", {}, { items: [{ title: "t", body: bold(10) }] }))).toBe(6);
    expect(chars(sec("voices", "v", {}, { items: [{ text: bold(10), name: "", attribute: "" }] }))).toBe(6);
  });
});
