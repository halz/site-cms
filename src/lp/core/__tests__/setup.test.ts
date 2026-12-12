import { describe, expect, it } from "vitest";
import { buildTemplateDoc, LP_TEMPLATES } from "@/lp/templates";
import { normalizeLpDoc, type LpDoc } from "../doc";
import { freeSlug, setupSlug } from "../slug";
import { addPhotos, carryPhotos, firstGallery, galleryPhotos, hasSetupMarker, parseSetupStep, removePhoto, setupPhotoCap, setupTitle, setupTitleRetry, shopFieldsShown, SETUP_PHOTO_MAX, withSetupMarker } from "../setup";

const doc = (id: string) => buildTemplateDoc(LP_TEMPLATES.find((t) => t.id === id)!);

describe("slug", () => {
  it("freeSlug は使用済みなら番号を足す", () => {
    expect(freeSlug("top", [])).toBe("top");
    expect(freeSlug("top", ["top"])).toBe("top-2");
    expect(freeSlug("top", ["top", "top-2"])).toBe("top-3");
  });
  it("setupSlug: ホームが無ければ top、あれば page-(数+1)", () => {
    expect(setupSlug(0, false, [])).toBe("top");
    expect(setupSlug(2, true, ["top"])).toBe("page-3");
    expect(setupSlug(2, true, ["page-3"])).toBe("page-3-2");
    expect(setupSlug(2, false, ["top"])).toBe("top-2");
  });
});

describe("名前と手順", () => {
  it("店名があればそれ(前後の空白を除き 60 文字まで)、なければトップページ", () => {
    expect(setupTitle("  カフェ ABC ")).toBe("カフェ ABC");
    expect(setupTitle("")).toBe("トップページ");
    expect(setupTitle("   ")).toBe("トップページ");
    expect(setupTitle(null)).toBe("トップページ");
    expect([...setupTitle("あ".repeat(80))]).toHaveLength(60);
  });
  it("名前が重なったときの次の名前も 60 文字に収まる", () => {
    expect(setupTitleRetry("ABC", 2)).toBe("ABC 2");
    expect([...setupTitleRetry("あ".repeat(60), 12)]).toHaveLength(60);
  });
  it("step は 2 か 3 だけ(それ以外は 2)", () => {
    expect(parseSetupStep("3")).toBe(3);
    expect(parseSetupStep("2")).toBe(2);
    for (const v of [undefined, "1", "4", "x", ["3", "2"]]) expect(parseSetupStep(v)).toBe(2);
  });
});

describe("目印", () => {
  it("目印の付いた生の下書きだけを見つける", () => {
    const d = doc("salon-luxe");
    expect(hasSetupMarker(d)).toBe(false);
    expect(hasSetupMarker(withSetupMarker(d))).toBe(true);
    for (const v of [null, undefined, "x", [], { setup: null }, { setup: { v: 2 } }, { setup: [] }]) expect(hasSetupMarker(v)).toBe(false);
  });
  it("normalizeLpDoc は目印を捨てる(編集画面・詳細画面の保存と公開で外れる)", () => {
    const marked = withSetupMarker(doc("salon-luxe"));
    const back = normalizeLpDoc(marked);
    expect("setup" in back).toBe(false);
    expect(JSON.stringify(back)).not.toContain('"setup"');
    expect(hasSetupMarker(JSON.parse(JSON.stringify(back)))).toBe(false);
  });
});

describe("店舗情報: 見本ごとに出る項目", () => {
  it("12 の見本それぞれで、店名・住所・電話は必ず出る。営業時間・定休日は基本情報/アクセス/ヘッダーが出るときだけ", () => {
    const table: Record<string, boolean> = {};
    for (const t of LP_TEMPLATES) {
      const d = buildTemplateDoc(t);
      const shown = shopFieldsShown(d);
      expect(shown.name && shown.address && shown.phone).toBe(true);
      table[t.id] = shown.hours;
    }
    // 見本の中身を変えたら、ここも見直す(手順 2・3 の表の項目が変わるため)
    expect(table).toMatchInlineSnapshot(`
      {
        "restaurant-greige": true,
        "restaurant-mono": true,
        "restaurant-street": true,
        "restaurant-wa": true,
        "salon-airy": true,
        "salon-luxe": true,
        "salon-natural": true,
        "salon-pop": true,
        "sign-brand": true,
        "sign-catalog": true,
        "sign-local": true,
        "sign-sales": true,
      }
    `);
  });
  it("非表示のセクションは数えない", () => {
    const d = doc("salon-luxe");
    const hidden: LpDoc = { ...d, header: { ...d.header, hours: false }, sections: d.sections.map((s) => ({ ...s, hidden: true }) as typeof s) };
    expect(shopFieldsShown(hidden).hours).toBe(false);
  });
  it("基本情報の shopRows・アクセスの showHours・ヘッダーの営業時間のどれかで出る", () => {
    const base = doc("salon-luxe");
    const none: LpDoc = {
      ...base,
      header: { ...base.header, hours: false },
      sections: base.sections.filter((s) => s.type !== "info" && s.type !== "access"),
    };
    expect(shopFieldsShown(none).hours).toBe(false);
    expect(shopFieldsShown({ ...none, header: { ...none.header, enabled: true, hours: true } }).hours).toBe(true);
    expect(shopFieldsShown({ ...none, header: { ...none.header, enabled: false, hours: true } }).hours).toBe(false);
  });
});

describe("写真(最初のギャラリー)", () => {
  const galleryDoc = () => LP_TEMPLATES.map((t) => buildTemplateDoc(t)).find((d) => firstGallery(d))!;
  const noGalleryDoc = () => LP_TEMPLATES.map((t) => buildTemplateDoc(t)).find((d) => !firstGallery(d))!;
  const url = (n: number) => `/lp/asset/${n}`;

  it("上限は ギャラリーの上限と 20 の小さいほう", () => {
    expect(setupPhotoCap()).toBe(Math.min(24, SETUP_PHOTO_MAX));
    expect(setupPhotoCap()).toBe(20);
  });
  it("見本のうち、ギャラリーの有る無しが分かれている(看板の見本は無い)", () => {
    const withG = LP_TEMPLATES.filter((t) => firstGallery(buildTemplateDoc(t))).map((t) => t.id);
    const without = LP_TEMPLATES.filter((t) => !firstGallery(buildTemplateDoc(t))).map((t) => t.id);
    expect({ withG, without }).toMatchInlineSnapshot(`
      {
        "withG": [
          "salon-luxe",
          "salon-natural",
          "salon-airy",
          "salon-pop",
          "restaurant-wa",
          "restaurant-greige",
          "restaurant-mono",
          "restaurant-street",
        ],
        "without": [
          "sign-local",
          "sign-catalog",
          "sign-brand",
          "sign-sales",
        ],
      }
    `);
  });
  it("足す・外す(最初のギャラリーだけ。重複・上限は足さない)", () => {
    const d = galleryDoc();
    const a = addPhotos(d, [url(1), url(2), url(2)]);
    expect(galleryPhotos(a)).toEqual([url(1), url(2)]);
    expect(galleryPhotos(removePhoto(a, url(1)))).toEqual([url(2)]);
    const many = addPhotos(d, Array.from({ length: 30 }, (_, i) => url(i)));
    expect(galleryPhotos(many)).toHaveLength(20);
    expect(galleryPhotos(addPhotos(many, [url(99)]))).toHaveLength(20);
    // 元は変えない
    expect(galleryPhotos(d)).toEqual([]);
  });
  it("ギャラリーが無い下書きでは何も起きない・移せないと分かる", () => {
    const d = noGalleryDoc();
    expect(addPhotos(d, [url(1)])).toBe(d);
    expect(carryPhotos(d, [url(1)])).toEqual({ doc: d, carried: false });
    expect(carryPhotos(d, [])).toEqual({ doc: d, carried: true });
  });
  it("作り直しでは、写真を新しいギャラリーへ移す", () => {
    const moved = carryPhotos(galleryDoc(), [url(1), url(2)]);
    expect(moved.carried).toBe(true);
    expect(galleryPhotos(moved.doc)).toEqual([url(1), url(2)]);
  });
  it("足した写真は、保存し直しても残る(正規化を通る)", () => {
    const a = addPhotos(galleryDoc(), ["/lp-assets/abcdefgh"]);
    const n = normalizeLpDoc(JSON.parse(JSON.stringify(a)));
    expect(n.sections.length).toBe(a.sections.length);
  });
});
