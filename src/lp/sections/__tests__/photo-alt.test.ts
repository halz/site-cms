// 中身の写真の説明(alt)のテスト。表示(view)が出す alt と、チェックが使う def.photos(p, variant) の alt が、同じ値・同じ順番であること。
// 順番: 自分の「写真の説明」 → 近くの文字(名前・題名・キャプション) → (写真が 1 枚だけのとき)見出し → 空。
// 数えない写真(hero・数字の背景・取引先のロゴ)は、これまでと同じ
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { type LpSection, type LpSectionType, normalizeLpDoc, LP_SECTIONS } from "@/lp/core/doc";
import { FULL_DATA } from "@/lp/core/__tests__/fixtures";
import { ALT_MAX } from "@/lp/core/seo-alt";
import { plainText } from "@/lp/ui/section-kit";
import { SECTION_DEFS } from "../defs";
import { LpSectionView } from "../views";

const IMG = "/site-assets/00000000000000000000000000000001";
const IMG2 = "/site-assets/00000000000000000000000000000002";

/** 正規化を通して、足りない項目を既定で埋めたセクションを作る */
const build = (type: LpSectionType, variant: string, props: Record<string, unknown>): LpSection =>
  normalizeLpDoc({ v: 1, sections: [{ id: "t1", type, variant, hidden: false, props }] }).sections[0];
// 連絡手段などが設定済みのお店(FULL_DATA)で出す。未設定だと、問い合わせのセクションは出ない
const html = (s: LpSection, editing = false) => renderToStaticMarkup(createElement(LpSectionView, { section: s, data: FULL_DATA, text: plainText, editing }));
/** 出力の <img> の alt を、出てくる順に(alt の属性が無い img は "<なし>") */
const imgAlts = (h: string): string[] => (h.match(/<img\b[^>]*>/g) ?? []).map((t) => t.match(/\balt="([^"]*)"/)?.[1] ?? "<なし>");
/** def.photos(チェックと同じ関数)の alt */
const specAlts = (s: LpSection): string[] => {
  const photos = (SECTION_DEFS as Record<string, { photos?: (p: unknown, v: string) => { alt: string }[] }>)[s.type].photos!;
  return photos(s.props, s.variant).map((x) => x.alt);
};

type Row = { img?: boolean; own?: string; near?: string; before?: boolean };
type Cfg = {
  type: LpSectionType;
  variants: string[];
  /** 1 枚の写真に対して出る <img> の数(施工事例のビフォーアフターは BEFORE と AFTER の 2 枚) */
  per?: (variant: string) => number;
  /** 行 → 項目(写真は img が false のとき無し。null = 項目ごと無い)。 near = 近くの文字 / own = 自分の説明 */
  item: (r: Row, variant: string) => Record<string, unknown> | null;
  key: string;
  /** セクションの見出しを入れる(見出しの入れ先が違う種類のため) */
  head: (h: string) => Record<string, unknown>;
  /** 近くの文字が空でも、その行が公開ページに出る(出ない種類では、見出しの代わりにならない) */
  blankNearShown: boolean;
};
const on = (r: Row) => (r.img === false ? null : IMG);

const CFGS: Cfg[] = [
  { type: "gallery", variants: ["grid", "scroll"], key: "images", head: (h) => ({ heading: h }), blankNearShown: true, item: (r) => (r.img === false ? null : { src: IMG, caption: r.near ?? "", alt: r.own ?? "" }) },
  { type: "people", variants: ["cards", "feature"], key: "items", head: (h) => ({ heading: h }), blankNearShown: false, item: (r) => ({ name: r.near ?? "", photo: on(r), photoAlt: r.own ?? "" }) },
  { type: "flow", variants: ["photo"], key: "steps", head: (h) => ({ heading: h }), blankNearShown: true, item: (r) => ({ title: r.near ?? "", body: "説明", image: on(r), imageAlt: r.own ?? "" }) },
  {
    type: "price", variants: ["photo"], key: "categories", head: (h) => ({ heading: h }), blankNearShown: false,
    // 料金は「カテゴリ > 行」。1 カテゴリに行を入れるので、項目 = カテゴリ 1 つに行 1 つ
    item: (r) => ({ name: "カテゴリ", rows: [{ name: r.near ?? "", price: "¥1,000", photo: on(r), photoAlt: r.own ?? "" }] }),
  },
  { type: "news", variants: ["latest"], key: "items", head: (h) => ({ heading: h }), blankNearShown: false, item: (r) => ({ title: r.near ?? "", body: "本文", image: on(r), imageAlt: r.own ?? "" }) },
  { type: "timeline", variants: ["photo"], key: "items", head: (h) => ({ heading: h }), blankNearShown: false, item: (r) => ({ year: "2000", title: r.near ?? "", body: "", image: on(r), imageAlt: r.own ?? "" }) },
  { type: "service", variants: ["photo"], key: "items", head: (h) => ({ heading: h }), blankNearShown: false, item: (r) => ({ name: r.near ?? "", desc: "説明", tags: [], image: on(r), imageAlt: r.own ?? "" }) },
  {
    type: "works", variants: ["grid", "compare"], key: "items", head: (h) => ({ heading: h }), blankNearShown: true, per: (v) => (v === "compare" ? 2 : 1),
    item: (r, v) => ({ title: r.near ?? "", image: on(r), imageAlt: r.own ?? "", ...(v === "compare" && r.img !== false && r.before !== false ? { imageBefore: IMG2, imageBeforeAlt: r.own ?? "" } : {}) }),
  },
];
// 「最新を大きく」は先頭の 1 件だけに写真が出る
const ONLY_FIRST = new Set<LpSectionType>(["news"]);

const sec = (c: Cfg, variant: string, rows: Row[], heading = "") => build(c.type, variant, { ...c.head(heading), [c.key]: rows.map((r) => c.item(r, variant)).filter((x) => x !== null) });

for (const c of CFGS) {
  describe(`${c.type}: 写真の説明`, () => {
    const per = (v: string) => c.per?.(v) ?? 1;
    const first = ONLY_FIRST.has(c.type);
    // 見せる枚数ぶんの期待(最新だけは 1 枚)
    const repeat = (v: string, alts: string[]) => alts.slice(0, first ? 1 : alts.length).flatMap((a) => Array<string>(per(v)).fill(a));

    for (const v of c.variants) {
      describe(`デザイン案 ${v}`, () => {
        it("表示される <img> の alt は、def.photos の alt と同じ順番・同じ値", () => {
          const rows: Row[] = [{ own: "自分1", near: "近く1" }, { near: "近く2" }, { img: false, near: "写真なし" }, { own: "自分4", near: "近く4" }, { own: "自分5", near: "近く5" }];
          const s = sec(c, v, rows, "見出し");
          expect(imgAlts(html(s))).toEqual(specAlts(s));
          expect(specAlts(s)).toEqual(repeat(v, ["自分1", "近く2", "自分4", "自分5"]));
          // 編集画面でも同じ(編集用の印は付くが、alt は変わらない)
          expect(imgAlts(html(s, true))).toEqual(imgAlts(html(s)));
          // 名前などが空の項目(公開ページには出ない)は、数えない
          if (c.blankNearShown) {
            const blank = sec(c, v, [{ near: "あり" }, {}, { near: "つぎ" }], "見出し");
            expect(imgAlts(html(blank))).toEqual(specAlts(blank));
          }
        });

        it("自分の説明が、近くの文字・見出しより先", () => {
          const s = sec(c, v, [{ own: "自分の説明", near: "近くの文字" }, { own: "ふたつめ", near: "近く" }], "見出し");
          expect(imgAlts(html(s))).toEqual(repeat(v, ["自分の説明", "ふたつめ"]));
          expect(specAlts(s)).toEqual(repeat(v, ["自分の説明", "ふたつめ"]));
        });

        it("近くの文字が、見出しより先(写真が 1 枚でも)", () => {
          const s = sec(c, v, [{ near: "近くの文字" }], "見出し");
          expect(imgAlts(html(s))).toEqual(repeat(v, ["近くの文字"]));
        });

        it("写真が 2 枚以上のとき、見出しは使わない(空のまま)", () => {
          if (!c.blankNearShown) return;
          const s = sec(c, v, [{ near: "" }, { near: "" }], "見出し");
          // 最新は先頭の 1 件だけなので、1 枚と数える
          expect(imgAlts(html(s))).toEqual(first ? repeat(v, ["見出し"]) : repeat(v, ["", ""]));
        });

        it("写真が 1 枚だけのとき、見出しを使う。見出しも無ければ空", () => {
          if (!c.blankNearShown) return;
          // 写真が全部で 1 枚(ビフォーアフターは BEFORE を付けない事例)
          const one: Row = { near: "", before: false };
          expect(imgAlts(html(sec(c, v, [one], "見出し")))).toEqual(["見出し"]);
          expect(imgAlts(html(sec(c, v, [one, { ...one, img: false }], "見出し")))).toEqual(["見出し"]);
          expect(imgAlts(html(sec(c, v, [one], "")))).toEqual([""]);
          // ビフォーアフターで BEFORE も出すと、写真は 2 枚になるので見出しは使わない
          if (per(v) === 2) expect(imgAlts(html(sec(c, v, [{ near: "" }], "見出し")))).toEqual(["", ""]);
        });

        it("写真が無い行は数えない・出ない", () => {
          const s = sec(c, v, [{ img: false, near: "写真なし" }], "見出し");
          expect(specAlts(s)).toEqual([]);
          expect(imgAlts(html(s))).toEqual([]);
        });

        it("説明は ALT_MAX 字まで。空白はまとめて前後を取る", () => {
          expect(imgAlts(html(sec(c, v, [{ own: "あ".repeat(ALT_MAX + 20), near: "近く" }])))).toEqual(repeat(v, ["あ".repeat(ALT_MAX)]));
          expect(imgAlts(html(sec(c, v, [{ own: "  海辺の   席  ", near: "近く" }])))).toEqual(repeat(v, ["海辺の 席"]));
        });
      });
    }

    it("写真の出ないデザイン案は、数えない", () => {
      for (const v of LP_SECTIONS[c.type].variants.map((x) => x.id).filter((id) => !c.variants.includes(id))) {
        const s = sec(c, v, [{ near: "近く" }], "見出し");
        expect(specAlts(s), v).toEqual([]);
        expect(imgAlts(html(s)), v).toEqual([]);
      }
    });
  });
}

describe("people: 名前が空の人は出ない(見出しを写真の説明にしない)", () => {
  it("名前が空 → 数えない・出ない", () => {
    const c = CFGS.find((x) => x.type === "people")!;
    const s = sec(c, "cards", [{ near: "" }], "見出し");
    expect(specAlts(s)).toEqual([]);
    expect(imgAlts(html(s))).toEqual([]);
  });
});

describe("news: 最新を大きく", () => {
  const c = CFGS.find((x) => x.type === "news")!;
  it("先頭のお知らせの写真だけ。2 件目以降の写真は数えない", () => {
    const s = sec(c, "latest", [{ own: "先頭", near: "題名1" }, { own: "2 件目", near: "題名2" }], "見出し");
    expect(specAlts(s)).toEqual(["先頭"]);
    expect(imgAlts(html(s))).toEqual(["先頭"]);
  });
  it("一覧・カードには写真が出ない", () => {
    for (const v of LP_SECTIONS.news.variants.map((x) => x.id).filter((id) => id !== "latest")) {
      const s = sec(c, v, [{ near: "題名" }]);
      expect(specAlts(s)).toEqual([]);
      expect(imgAlts(html(s))).toEqual([]);
    }
  });
});

describe("timeline: 新しい順のとき、表示の順に並ぶ", () => {
  const c = CFGS.find((x) => x.type === "timeline")!;
  it("order=desc で、alt も逆順", () => {
    const base = sec(c, "photo", [{ near: "一番目" }, { near: "二番目" }, { near: "三番目" }]);
    const desc = { ...base, props: { ...base.props, order: "desc" } } as LpSection;
    expect(imgAlts(html(base))).toEqual(["一番目", "二番目", "三番目"]);
    expect(imgAlts(html(desc))).toEqual(["三番目", "二番目", "一番目"]);
    expect(specAlts(desc)).toEqual(["三番目", "二番目", "一番目"]);
  });
});

describe("works: ビフォーアフター", () => {
  const c = CFGS.find((x) => x.type === "works")!;
  it("BEFORE → AFTER の順に 2 枚。それぞれ自分の説明があればそれを使う", () => {
    const s = build("works", "compare", { heading: "見出し", items: [{ title: "浴室", image: IMG, imageBefore: IMG2, imageAlt: "あとの浴室", imageBeforeAlt: "前の浴室" }, { title: "玄関", image: IMG, imageBefore: IMG2 }] });
    expect(imgAlts(html(s))).toEqual(["前の浴室", "あとの浴室", "玄関", "玄関"]);
    expect(specAlts(s)).toEqual(["前の浴室", "あとの浴室", "玄関", "玄関"]);
  });
  it("BEFORE が無い事例は、AFTER だけ。表(table)は写真が出ない", () => {
    const s = build("works", "compare", { items: [{ title: "和室", image: IMG }] });
    expect(imgAlts(html(s))).toEqual(["和室"]);
    expect(specAlts(build("works", "table", { items: [{ title: "和室", image: IMG }] }))).toEqual([]);
    expect(c.type).toBe("works");
  });
});

describe("price: 行の順(カテゴリをまたぐ)", () => {
  it("カテゴリ → 行の順に並び、品名が空の行は出ない・数えない", () => {
    const s = build("price", "photo", {
      categories: [
        { name: "A", rows: [{ name: "カット", price: "¥1", photo: IMG }, { name: "", price: "¥2", photo: IMG }] },
        { name: "B", rows: [{ name: "カラー", price: "¥3", photo: IMG, photoAlt: "カラーの写真" }] },
      ],
    });
    expect(imgAlts(html(s))).toEqual(["カット", "カラーの写真"]);
    expect(specAlts(s)).toEqual(["カット", "カラーの写真"]);
  });
});

describe("写真 1 枚だけのセクション(見出しを使う)", () => {
  const cases: { type: LpSectionType; variant: string; headKey: string; img: string }[] = [
    { type: "concept", variant: "photo", headKey: "heading", img: "image" },
    { type: "contact", variant: "split", headKey: "heading", img: "image" },
    { type: "campaign", variant: "image", headKey: "title", img: "image" },
  ];
  for (const c of cases) {
    describe(c.type, () => {
      it("自分の説明 → 見出し → 空", () => {
        const mk = (extra: Record<string, unknown>) => build(c.type, c.variant, { [c.headKey]: "見出し", [c.img]: IMG, ...extra });
        expect(imgAlts(html(mk({ imageAlt: "自分の説明" })))).toEqual(["自分の説明"]);
        expect(imgAlts(html(mk({})))).toEqual(["見出し"]);
        expect(imgAlts(html(mk({ [c.headKey]: "" })))).toEqual([""]);
        const s = mk({ imageAlt: "自分の説明" });
        expect(specAlts(s)).toEqual(["自分の説明"]);
        expect(specAlts(mk({}))).toEqual(["見出し"]);
      });
      it("写真が無い・写真の出ないデザイン案は、数えない", () => {
        expect(specAlts(build(c.type, c.variant, { [c.headKey]: "見出し", [c.img]: null }))).toEqual([]);
        for (const v of LP_SECTIONS[c.type].variants.map((x) => x.id).filter((id) => id !== c.variant)) {
          const s = build(c.type, v, { [c.headKey]: "見出し", [c.img]: IMG });
          expect(specAlts(s), v).toEqual([]);
          expect(imgAlts(html(s)), v).toEqual([]);
        }
      });
    });
  }
});

describe("数えない写真は、これまでと同じ", () => {
  it("hero: 写真の alt は空のまま(全デザイン案)", () => {
    for (const v of LP_SECTIONS.hero.variants.map((x) => x.id)) {
      const s = build("hero", v, { image: IMG, title: "題名", heading: "題名" });
      const alts = imgAlts(html(s));
      expect(alts.every((a) => a === ""), `${v}: ${alts.join("|")}`).toBe(true);
      expect((SECTION_DEFS.hero as { photos?: unknown }).photos).toBeUndefined();
    }
  });
  it("stats: 背景の写真の alt は空のまま", () => {
    for (const v of LP_SECTIONS.stats.variants.map((x) => x.id)) {
      const s = build("stats", v, { image: IMG, heading: "見出し" });
      expect(imgAlts(html(s)).every((a) => a === ""), v).toBe(true);
    }
    expect((SECTION_DEFS.stats as { photos?: unknown }).photos).toBeUndefined();
  });
  it("clients: ロゴの alt は取引先の名前のまま", () => {
    const s = build("clients", "logos", { items: [{ name: "株式会社A", kind: "", logo: IMG }, { name: "B 工務店", kind: "", logo: IMG2 }] });
    expect(imgAlts(html(s))).toEqual(["株式会社A", "B 工務店"]);
    expect((SECTION_DEFS.clients as { photos?: unknown }).photos).toBeUndefined();
  });
});
