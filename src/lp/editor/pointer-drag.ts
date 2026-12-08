// ポインタ(マウス・指・ペン)でのドラッグの進行。HTML5 の drag & drop は使わない(タッチで動かないため)。
// 持ち手で pointerdown → しきい値(マウス 4px / タッチ 6px)を超えるまでは何も起きない → 動かす → 離したら落とす。
// Esc / pointercancel / ウィンドウのフォーカスが外れる / キャンバスの外へ 24px 以上出る(外で離したときも)で、何も保存せずにやめる。上下の端(edge)に入ったら、スクロールする欄を自動で動かす。
// 途中の位置は呼び出し側の表示だけで、内容(履歴)には入れない。落としたとき 1 回だけ onDrop を呼ぶ

import { autoScrollSpeed, dragStarted, outsideBy, rectOf } from "./direct-geometry";

export type PointerDragOptions = {
  /** 掴んだ持ち手の pointerdown の位置・種類 */
  start: { pointerId: number; x: number; y: number; touch: boolean };
  /** ポインタを捕まえる要素(持ち手)。無くてもよい */
  handle?: Element | null;
  /** 自動スクロールする欄(キャンバス)。外へ出たかの判定にも使う */
  scroller: HTMLElement;
  /** 端の自動スクロール: 端からの幅と、1 フレームの最大の速さ */
  edge: number;
  maxSpeed: number;
  /** しきい値を超えて、ドラッグが始まった */
  onStart: () => void;
  /** ポインタの動き・自動スクロールのあと(画面の座標)。落とす位置の計算と表示はここ */
  onMove: (x: number, y: number) => void;
  /** 離した(ドラッグが始まっていたときだけ) */
  onDrop: (x: number, y: number) => void;
  /** やめた(Esc・pointercancel・外へ出た)。ドラッグが始まっていたときだけ */
  onCancel: () => void;
  /** 始まっていたかどうかによらず、終わったとき(表示を片付ける) */
  onEnd?: () => void;
  /** すでに始まっている状態で引き継ぐ(並べ替えモードへ移ったとき) */
  started?: boolean;
};

/** ドラッグを始める。返す関数でいつでも中断できる(アンマウントのとき) */
export function runPointerDrag(o: PointerDragOptions): () => void {
  let started = false;
  let done = false;
  let x = o.start.x;
  let y = o.start.y;
  let raf = 0;
  const savedCursor = document.body.style.cursor;

  const begin = () => {
    started = true;
    document.body.style.cursor = "grabbing";
    o.onStart();
    tick();
  };
  const tick = () => {
    raf = requestAnimationFrame(() => {
      if (done) return;
      const r = o.scroller.getBoundingClientRect();
      const speed = autoScrollSpeed(y, r.top, r.bottom, o.edge, o.maxSpeed);
      if (speed) {
        o.scroller.scrollTop += speed;
        o.onMove(x, y);
      }
      tick();
    });
  };
  const finish = (how: "drop" | "cancel") => {
    if (done) return;
    done = true;
    cancelAnimationFrame(raf);
    window.removeEventListener("pointermove", move, true);
    window.removeEventListener("pointerup", up, true);
    window.removeEventListener("pointercancel", cancel, true);
    window.removeEventListener("keydown", key, true);
    window.removeEventListener("blur", blur);
    document.body.style.cursor = savedCursor;
    try {
      if (o.handle && o.handle.hasPointerCapture?.(o.start.pointerId)) o.handle.releasePointerCapture(o.start.pointerId);
    } catch {
      // 持ち手がもう無い(並べ替えモードへ移った)
    }
    if (started) {
      if (how === "drop") o.onDrop(x, y);
      else o.onCancel();
    }
    o.onEnd?.();
  };
  const move = (e: PointerEvent) => {
    if (e.pointerId !== o.start.pointerId || done) return;
    x = e.clientX;
    y = e.clientY;
    if (!started) {
      if (!dragStarted(x - o.start.x, y - o.start.y, o.start.touch)) return;
      begin();
    }
    if (outsideBy(rectOf(o.scroller.getBoundingClientRect()), x, y, 24)) return finish("cancel");
    o.onMove(x, y);
  };
  const up = (e: PointerEvent) => {
    if (e.pointerId !== o.start.pointerId || done) return;
    // 動かさずにキャンバスの外で離したとき(速く動かした・外から戻らず離した)も、外で落としたことにはしない
    if (started && Number.isFinite(e.clientX) && outsideBy(rectOf(o.scroller.getBoundingClientRect()), e.clientX, e.clientY, 24)) return finish("cancel");
    finish("drop");
  };
  // ウィンドウから離れた(別のアプリへ切り替えた・ダイアログが出た)ら、離したことが届かないので、やめる
  const blur = () => finish("cancel");
  const cancel = (e: PointerEvent) => {
    if (e.pointerId === o.start.pointerId) finish("cancel");
  };
  const key = (e: KeyboardEvent) => {
    if (e.key !== "Escape") return;
    e.preventDefault();
    e.stopPropagation();
    finish("cancel");
  };

  try {
    o.handle?.setPointerCapture?.(o.start.pointerId);
  } catch {
    // 捕まえられなくても、window で受ける
  }
  window.addEventListener("pointermove", move, true);
  window.addEventListener("pointerup", up, true);
  window.addEventListener("pointercancel", cancel, true);
  window.addEventListener("keydown", key, true);
  window.addEventListener("blur", blur);
  if (o.started) {
    begin();
    o.onMove(x, y);
  }
  return () => finish("cancel");
}
