// ポインタのドラッグの進行(pointer-drag.ts)。ブラウザの無い単体テストなので、window・document・スクロールする欄・持ち手は小さな偽物で代える。
// しきい値・離す・Esc・pointercancel に加えて、ウィンドウのフォーカス喪失・ポインター捕捉の喪失・枠の外で離したときを固定する
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { runPointerDrag } from "../pointer-drag";

let win: EventTarget;
const body = { style: { cursor: "auto" } };
const ev = (type: string, props: Record<string, unknown> = {}) => win.dispatchEvent(Object.assign(new Event(type, { cancelable: true }), { pointerId: 1, ...props }));
const move = (x: number, y: number, pointerId = 1) => ev("pointermove", { clientX: x, clientY: y, pointerId });
const up = (x: number, y: number, pointerId = 1) => ev("pointerup", { clientX: x, clientY: y, pointerId });
const key = (k: string) => ev("keydown", { key: k });

/** 画面の (0,0)-(400,600) にあるスクロールする欄 */
const scroller = () => ({ scrollTop: 0, getBoundingClientRect: () => ({ left: 0, top: 0, right: 400, bottom: 600 }) }) as unknown as HTMLElement;

function setup(over: { handle?: Element | null; touch?: boolean } = {}) {
  const calls = { start: vi.fn(), move: vi.fn(), drop: vi.fn(), cancel: vi.fn(), end: vi.fn() };
  const stop = runPointerDrag({
    start: { pointerId: 1, x: 100, y: 100, touch: over.touch ?? false },
    handle: over.handle,
    scroller: scroller(),
    edge: 56,
    maxSpeed: 18,
    onStart: calls.start,
    onMove: calls.move,
    onDrop: calls.drop,
    onCancel: calls.cancel,
    onEnd: calls.end,
  });
  return { calls, stop };
}

beforeEach(() => {
  win = new EventTarget();
  body.style.cursor = "auto";
  vi.stubGlobal("window", win);
  vi.stubGlobal("document", { body });
  vi.stubGlobal("requestAnimationFrame", () => 1);
  vi.stubGlobal("cancelAnimationFrame", () => {});
});
afterEach(() => vi.unstubAllGlobals());

describe("runPointerDrag", () => {
  it("しきい値(マウス 4px)を超えるまでは何も起きない。超えたら始まり、離すと 1 回だけ落とす", () => {
    const { calls } = setup();
    move(102, 100);
    expect(calls.start).not.toHaveBeenCalled();
    move(120, 140);
    expect(calls.start).toHaveBeenCalledTimes(1);
    expect(calls.move).toHaveBeenLastCalledWith(120, 140);
    expect(body.style.cursor).toBe("grabbing");
    up(120, 140);
    expect(calls.drop).toHaveBeenCalledTimes(1);
    expect(calls.drop).toHaveBeenCalledWith(120, 140);
    expect(calls.cancel).not.toHaveBeenCalled();
    expect(calls.end).toHaveBeenCalledTimes(1);
    expect(body.style.cursor).toBe("auto");
  });

  it("しきい値を超えないまま離したら、始まっていないので、落とさない・やめたとも言わない(終わりだけ)", () => {
    const { calls } = setup();
    move(101, 101);
    up(101, 101);
    expect(calls.start).not.toHaveBeenCalled();
    expect(calls.drop).not.toHaveBeenCalled();
    expect(calls.cancel).not.toHaveBeenCalled();
    expect(calls.end).toHaveBeenCalledTimes(1);
  });

  it("タッチは 6px を超えてから始まる", () => {
    const { calls } = setup({ touch: true });
    move(105, 100);
    expect(calls.start).not.toHaveBeenCalled();
    move(108, 100);
    expect(calls.start).toHaveBeenCalledTimes(1);
  });

  it("Esc・pointercancel: 落とさずにやめる。やめたあとの動き・離しは無視する", () => {
    for (const stopper of [() => key("Escape"), () => ev("pointercancel")]) {
      const { calls } = setup();
      move(150, 150);
      stopper();
      expect(calls.cancel).toHaveBeenCalledTimes(1);
      expect(calls.drop).not.toHaveBeenCalled();
      move(200, 200);
      up(200, 200);
      expect(calls.drop).not.toHaveBeenCalled();
      expect(calls.end).toHaveBeenCalledTimes(1);
    }
  });

  it("ほかのポインター(別の指)の動き・離しは無視する", () => {
    const { calls } = setup();
    move(150, 150);
    move(300, 300, 2);
    up(300, 300, 2);
    expect(calls.drop).not.toHaveBeenCalled();
    expect(calls.move).toHaveBeenCalledTimes(1);
    up(150, 150);
    expect(calls.drop).toHaveBeenCalledTimes(1);
  });

  it("ウィンドウのフォーカスが外れたら(別のアプリへ切り替え)、落とさずにやめる。あとで離しても落ちない", () => {
    const { calls } = setup();
    move(150, 150);
    win.dispatchEvent(new Event("blur"));
    expect(calls.cancel).toHaveBeenCalledTimes(1);
    expect(calls.drop).not.toHaveBeenCalled();
    up(150, 150);
    expect(calls.drop).not.toHaveBeenCalled();
    expect(body.style.cursor).toBe("auto");
  });

  it("ウィンドウのフォーカスが外れても、まだ始まっていなければ、何も言わずに終わる", () => {
    const { calls } = setup();
    win.dispatchEvent(new Event("blur"));
    expect(calls.cancel).not.toHaveBeenCalled();
    expect(calls.end).toHaveBeenCalledTimes(1);
  });

  it("枠(スクロールする欄)の外へ 24px 以上出たら、やめる。24px 以内なら続ける", () => {
    const a = setup();
    move(150, 150);
    move(415, 150); // 右へ 15px はみ出し
    expect(a.calls.cancel).not.toHaveBeenCalled();
    move(430, 150); // 30px
    expect(a.calls.cancel).toHaveBeenCalledTimes(1);
    expect(a.calls.drop).not.toHaveBeenCalled();
  });

  it("枠の外で離したとき(動きが届かないまま離した): 落とさずにやめる。枠の中・縁の近くなら落とす", () => {
    const out = setup();
    move(150, 150);
    up(500, 150);
    expect(out.calls.cancel).toHaveBeenCalledTimes(1);
    expect(out.calls.drop).not.toHaveBeenCalled();
    const near = setup();
    move(150, 150);
    up(410, 150);
    expect(near.calls.drop).toHaveBeenCalledTimes(1);
  });

  it("ポインターの捕捉が外れても(持ち手の lostpointercapture)、window で受け続けて、離したら落とす。離したあとは捕捉を解く", () => {
    const handle = Object.assign(new EventTarget(), { setPointerCapture: vi.fn(), hasPointerCapture: vi.fn(() => true), releasePointerCapture: vi.fn() });
    const { calls } = setup({ handle: handle as unknown as Element });
    expect(handle.setPointerCapture).toHaveBeenCalledWith(1);
    move(150, 150);
    handle.dispatchEvent(new Event("lostpointercapture"));
    move(160, 170);
    expect(calls.move).toHaveBeenLastCalledWith(160, 170);
    up(160, 170);
    expect(calls.drop).toHaveBeenCalledWith(160, 170);
    expect(handle.releasePointerCapture).toHaveBeenCalledWith(1);
  });

  it("返した関数で中断すると、やめたことになる(アンマウント)", () => {
    const { calls, stop } = setup();
    move(150, 150);
    stop();
    expect(calls.cancel).toHaveBeenCalledTimes(1);
    expect(calls.end).toHaveBeenCalledTimes(1);
    stop();
    expect(calls.end).toHaveBeenCalledTimes(1);
  });
});
