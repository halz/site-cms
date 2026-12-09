// P6b(項目 7・8): 強調色の帯が 3 つ以上のときの知らせの判定(core/rhythm.ts)と、料金・基本情報・お知らせの既定の文章(指示文でなく、サンプルの文章)
import { describe, expect, it } from "vitest";
import { defaultProps, type LpSection, newSection, normalizeProps } from "../doc";
import { accentBandIds, ACCENT_BAND_NOTICE_MIN, newAccentBand } from "../rhythm";
import { sampleLeft } from "../sample";
import { EMPTY_DATA, FULL_DATA } from "./fixtures";
import { LEGACY_FALLBACK } from "@/lp/sections/__tests__/legacy-fallback";

const sec = (type: LpSection["type"], id: string, variant: string | null, props: Record<string, unknown> = {}, extra: Partial<LpSection> = {}): LpSection => {
  const s = newSection(type, id);
  return { ...s, ...(variant ? { variant } : null), ...extra, props: { ...s.props, ...props } } as LpSection;
};
const stat = { items: [{ value: "12", unit: "年", label: "営業", caption: "" }] };
const band = (id: string) => sec("stats", id, "band", stat);

describe("強調色の帯の数え方", () => {
  it("数えるのは、色の帯のキャンペーン・予約の帯・数字の帯(行以外)。普通のセクション・メインビジュアルは数えない", () => {
    const secs = [sec("hero", "h", null), sec("concept", "c", null), sec("campaign", "ca", "banner"), sec("cta", "ct", "band"), band("s1"), sec("stats", "row", "row", stat)];
    expect(accentBandIds(secs, FULL_DATA)).toEqual(["ca", "ct", "s1"]);
  });
  it("数えないもの: 非表示・公開ページに出ない(数字が空)・写真のある数字の帯(写真の帯)。写真の無い写真の案は色の帯なので数える", () => {
    const secs = [band("a"), { ...band("b"), hidden: true }, sec("stats", "c", "band", { items: [{ value: "", unit: "", label: "x", caption: "" }] }), sec("stats", "p", "photo", { ...stat, image: "/site-assets/x" }), sec("stats", "q", "photo", { ...stat, image: null })];
    expect(accentBandIds(secs as LpSection[], FULL_DATA)).toEqual(["a", "q"]);
  });
  it("3 つ目を付けた瞬間だけ、そのセクションの ID を返す(2 つ → 3 つ)", () => {
    const before = [band("a"), band("b"), sec("campaign", "c", "card")];
    const after = [band("a"), band("b"), sec("campaign", "c", "banner")];
    expect(ACCENT_BAND_NOTICE_MIN).toBe(3);
    expect(newAccentBand(before, after, FULL_DATA)).toBe("c");
    // 追加(新しいセクション)・複製・非表示を戻す、でも同じ
    expect(newAccentBand([band("a"), band("b")], [band("a"), band("b"), band("c")], FULL_DATA)).toBe("c");
    expect(newAccentBand([band("a"), band("b"), { ...band("c"), hidden: true }], [band("a"), band("b"), band("c")], FULL_DATA)).toBe("c");
  });
  it("出さないとき: すでに 3 つ以上(4 つ目・5 つ目)・3 つに届かない・減った・変わらない・開いたとき(前後が同じ)", () => {
    const three = [band("a"), band("b"), band("c")];
    expect(newAccentBand(three, [...three, band("d")], FULL_DATA)).toBeNull();
    expect(newAccentBand([band("a")], [band("a"), band("b")], FULL_DATA)).toBeNull();
    expect(newAccentBand(three, [band("a"), band("b")], FULL_DATA)).toBeNull();
    expect(newAccentBand(three, three, FULL_DATA)).toBeNull();
  });
  it("写真の帯を 3 つ目に付けても出さない(数えない)", () => {
    const two = [band("a"), band("b")];
    expect(newAccentBand(two, [...two, sec("stats", "p", "photo", { ...stat, image: "/site-assets/x" })], FULL_DATA)).toBeNull();
  });
  it("データの有無に関係しない種類で数える(空のデータでも同じ)", () => {
    expect(accentBandIds([band("a"), band("b")], EMPTY_DATA)).toEqual(["a", "b"]);
  });
});

const INSTRUCTION = /(書きます|入れます|書いてください|入れてください|入力してください|ここに|書き換え|を付けると|になります。$|と書きます)/;
const texts = (type: "price" | "info" | "news") => {
  const out: string[] = [];
  const walk = (v: unknown) => {
    if (typeof v === "string") out.push(v);
    else if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === "object") Object.values(v).forEach(walk);
  };
  walk(defaultProps(type));
  return out.filter((t) => t.trim());
};

describe("新しいセクションの既定の文章(料金・基本情報・お知らせ): 指示文でなく、サンプルの文章", () => {
  it.each(["price", "info", "news"] as const)("%s: お店の人への指示(「書きます」「ここに」など)を含まない", (type) => {
    for (const t of texts(type)) expect(INSTRUCTION.test(t), `${type}: ${t}`).toBe(false);
  });
  it.each(["price", "info", "news"] as const)("%s: 説明・注記・題・本文・値の文章は「◯」を含む(= サンプルのまま、と数える)", (type) => {
    const s = newSection(type, "x1") as LpSection;
    const left = sampleLeft({ sections: [s], sample: undefined }).items.map((i) => i.path);
    // 見出し・札・見出しのラベル・メニュー名・カテゴリ名などの短い言葉は、そのままでよい言葉(◯ を含まなくてよい)
    const mustHave: Record<typeof type, RegExp[]> = {
      price: [/^categories\.0\.rows\.\d\.desc$/, /^footnote$/, /^lead$/],
      info: [/^rows\.[01]\.value$/, /^rows\.2\.value$/],
      news: [/^items\.0\.title$/, /^items\.0\.body$/, /^items\.1\.title$/],
    };
    for (const re of mustHave[type]) expect(left.some((p) => re.test(p)), `${type}: ${re}`).toBe(true);
  });
  it("保存済みのページ: 値が入っている文章は変わらない(空の欄に既定が入ることもない)", () => {
    for (const type of ["price", "info", "news"] as const) {
      const d = defaultProps(type) as Record<string, unknown>;
      // 空の文字を保存した欄は、空のまま(既定で埋めない)
      const blank = normalizeProps(type, { eyebrow: "", heading: "", lead: "", footnote: "", note: "" }) as unknown as Record<string, unknown>;
      for (const k of ["eyebrow", "heading", "lead", "footnote", "note"]) if (k in d) expect(blank[k], `${type}.${k}`).toBe("");
    }
    // 値が欠けたとき(正規化の「足りない値」)は、これまでの既定の文章のまま
    for (const [type, fields] of Object.entries(LEGACY_FALLBACK)) {
      const got = normalizeProps(type as "price", {}) as unknown as Record<string, unknown>;
      for (const [k, v] of Object.entries(fields!)) expect(got[k], `${type}.${k}`).toEqual(v);
    }
  });
});
