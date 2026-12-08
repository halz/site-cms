// メニューを開いたまま幅が広がったとき(横並びへ切り替わったとき)に、メニューを閉じる判定
import { describe, expect, it, vi } from "vitest";
import { type MenuFitEnv, watchMenuButton } from "../menu-fit";

/** 幅で、ボタンの表示を切り替える模擬(横並びになる幅 768px から、ボタンは display: none) */
function fake(width: number) {
  let w = width;
  const listeners = new Set<() => void>();
  const env: MenuFitEnv = {
    observe: (_el, cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    hidden: () => w >= 768,
  };
  return { env, resize: (n: number) => ((w = n), [...listeners].forEach((f) => f())), listeners };
}
const el = {} as Element;

describe("watchMenuButton", () => {
  it("開く → 境界をまたいで広げる → メニューを閉じる(状態を戻せる)", () => {
    const f = fake(390);
    const close = vi.fn();
    watchMenuButton(el, () => el, close, f.env);
    expect(close).not.toHaveBeenCalled(); // 狭いままなら閉じない
    f.resize(600);
    expect(close).not.toHaveBeenCalled();
    f.resize(1100); // 境界(768)をまたぐ
    expect(close).toHaveBeenCalledTimes(1);
  });

  it("もともと広い(ボタンが隠れている)ときは、始めた時点で閉じる", () => {
    const close = vi.fn();
    watchMenuButton(el, () => el, close, fake(1100).env);
    expect(close).toHaveBeenCalledTimes(1);
  });

  it("止めたあとは、幅が変わっても何もしない", () => {
    const f = fake(390);
    const close = vi.fn();
    const stop = watchMenuButton(el, () => el, close, f.env);
    stop();
    expect(f.listeners.size).toBe(0);
    f.resize(1100);
    expect(close).not.toHaveBeenCalled();
  });

  it("ボタンが無いとき・ブラウザの機能が無いとき(サーバー)は何もしない", () => {
    const close = vi.fn();
    const f = fake(1100);
    watchMenuButton(el, () => null, close, f.env);
    f.resize(1200);
    expect(close).not.toHaveBeenCalled();
    expect(() => watchMenuButton(el, () => el, close, null)()).not.toThrow();
  });
});
