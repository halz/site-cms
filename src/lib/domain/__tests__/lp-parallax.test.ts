import { describe, expect, it } from "vitest";
import { DEFAULT_LP_PARALLAX } from "../lp";
import { BACKDROP_OVERHANG, BACKDROP_SCREENS, backdropScreenView, backdropView, parallaxVars } from "../lp-parallax";

/**
 * lp-parallax.css の .lp-backdrop-img と同じ手順で、枠に見える範囲を求める(確かめ用に、手順どおりに書いたもの):
 * 枠の zoom 倍の箱を (枠 - 箱) × focus の位置に置き、箱いっぱいに写真を敷いて(cover)、object-position = focus で合わせる
 */
function cssView(image: { w: number; h: number }, frame: { w: number; h: number }, fx: number, fy: number, zoom: number) {
  const bw = frame.w * zoom;
  const bh = frame.h * zoom;
  const boxLeft = (frame.w - bw) * fx;
  const boxTop = (frame.h - bh) * fy;
  const s = Math.max(bw / image.w, bh / image.h);
  const dw = image.w * s;
  const dh = image.h * s;
  const imgLeft = boxLeft + (bw - dw) * fx;
  const imgTop = boxTop + (bh - dh) * fy;
  return { x: -imgLeft / dw, y: -imgTop / dh, w: frame.w / dw, h: frame.h / dh };
}

describe("パララックスの背景の見える範囲", () => {
  const landscape = { w: 3000, h: 2000 };
  const portrait = { w: 1200, h: 1800 };
  const pcLayer = { w: 1440, h: 900 + BACKDROP_OVERHANG };

  it("既定(中央・100%): 横長の写真を PC の層に敷くと、高さは全部・左右を少し切り取る", () => {
    const r = backdropView(landscape, pcLayer, DEFAULT_LP_PARALLAX);
    expect(r.h).toBe(1);
    expect(r.y).toBe(0);
    expect(r.w).toBeCloseTo(1440 / 1530, 6);
    expect(r.x).toBeCloseTo((1 - 1440 / 1530) / 2, 6);
  });

  it("大きさ 200%・左下寄り: 見える範囲は半分の大きさで、選んだ所の側に寄る", () => {
    const r = backdropView(landscape, pcLayer, { focusX: 20, focusY: 80, zoom: 200 });
    expect(r.w).toBeCloseTo(1440 / 1530 / 2, 6);
    expect(r.h).toBeCloseTo(0.5, 6);
    expect(r.x).toBeCloseTo((1 - r.w) * 0.2, 6);
    expect(r.y).toBeCloseTo(0.4, 6);
  });

  it("CSS の手順と同じ結果になり、選んだ所はどの画面でも見える範囲に入る", () => {
    for (const image of [landscape, portrait, { w: 800, h: 800 }]) {
      for (const frame of [pcLayer, { w: 390, h: 844 + BACKDROP_OVERHANG }, { w: 900, h: 700 }]) {
        for (const [fx, fy, zoom] of [
          [0, 0, 100],
          [50, 50, 100],
          [100, 100, 250],
          [13, 77, 140],
          [90, 5, 180],
        ]) {
          const r = backdropView(image, frame, { focusX: fx, focusY: fy, zoom });
          const c = cssView(image, frame, fx / 100, fy / 100, zoom / 100);
          for (const k of ["x", "y", "w", "h"] as const) expect(r[k]).toBeCloseTo(c[k], 9);
          expect(fx / 100).toBeGreaterThanOrEqual(r.x - 1e-9);
          expect(fx / 100).toBeLessThanOrEqual(r.x + r.w + 1e-9);
          expect(fy / 100).toBeGreaterThanOrEqual(r.y - 1e-9);
          expect(fy / 100).toBeLessThanOrEqual(r.y + r.h + 1e-9);
          expect(r.x).toBeGreaterThanOrEqual(0);
          expect(r.y).toBeGreaterThanOrEqual(0);
          expect(r.x + r.w).toBeLessThanOrEqual(1 + 1e-9);
          expect(r.y + r.h).toBeLessThanOrEqual(1 + 1e-9);
        }
      }
    }
  });

  it("画面ごとの見え方: スマホは縦に細く、層の下の余り(上へずらす分)は最初は見えない", () => {
    const sp = backdropScreenView(landscape, "sp", DEFAULT_LP_PARALLAX);
    const s = BACKDROP_SCREENS.sp;
    const layer = backdropView(landscape, { w: s.w, h: s.h + BACKDROP_OVERHANG }, DEFAULT_LP_PARALLAX);
    expect(sp.w).toBeCloseTo(layer.w, 9);
    expect(sp.w).toBeLessThan(0.3);
    expect(sp.h).toBeCloseTo(s.h / (s.h + BACKDROP_OVERHANG), 9);
    const pc = backdropScreenView(landscape, "pc", DEFAULT_LP_PARALLAX);
    expect(pc.w).toBeGreaterThan(sp.w);
  });

  it("写真・枠の大きさが分からないときは、全体を返す", () => {
    expect(backdropView({ w: 0, h: 0 }, pcLayer, DEFAULT_LP_PARALLAX)).toEqual({ x: 0, y: 0, w: 1, h: 1 });
  });

  it("CSS 変数: 位置・大きさは 0〜1・倍率、透過度は不透明度の %", () => {
    expect(parallaxVars({ focusX: 20, focusY: 75, zoom: 150, cardClear: 30, cardBlur: true })).toEqual({
      "--lpp-fx": "0.2",
      "--lpp-fy": "0.75",
      "--lpp-zoom": "1.5",
      "--lpp-card-alpha": "70%",
    });
    expect(parallaxVars(DEFAULT_LP_PARALLAX)["--lpp-card-alpha"]).toBe("100%");
  });
});
