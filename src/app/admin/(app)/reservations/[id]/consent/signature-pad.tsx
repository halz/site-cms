"use client";

import { useEffect, useRef, useState } from "react";

/**
 * 指・ペンで署名してもらうキャンバス。描いた内容は PNG の data URL として hidden input に入れる。
 * 画面幅に合わせて表示サイズを変えつつ、内部は固定解像度にして保存画像の大きさを一定にする
 */
export function SignaturePad({ name = "signature" }: { name?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const drawing = useRef(false);
  const [empty, setEmpty] = useState(true);
  const W = 900;
  const H = 300;

  useEffect(() => {
    const c = canvasRef.current!;
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, W, H);
    ctx.lineWidth = 4;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#111111";
    c.dataset.ready = "1"; // ハイドレーション後に描けることをテストやスタイルから分かるように
  }, []);

  const pos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const c = canvasRef.current!;
    const r = c.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H };
  };
  const start = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const ctx = canvasRef.current!.getContext("2d")!;
    const p = pos(e);
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    drawing.current = true;
    canvasRef.current!.setPointerCapture(e.pointerId);
  };
  const move = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawing.current) return;
    e.preventDefault();
    const ctx = canvasRef.current!.getContext("2d")!;
    const p = pos(e);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    if (empty) setEmpty(false);
  };
  const end = () => {
    if (!drawing.current) return;
    drawing.current = false;
    if (inputRef.current) inputRef.current.value = canvasRef.current!.toDataURL("image/png");
  };
  const clear = () => {
    const c = canvasRef.current!;
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, W, H);
    if (inputRef.current) inputRef.current.value = "";
    setEmpty(true);
  };

  return (
    <div className="space-y-2">
      <div className="relative">
        <canvas
          ref={canvasRef}
          width={W}
          height={H}
          onPointerDown={start}
          onPointerMove={move}
          onPointerUp={end}
          onPointerCancel={end}
          className="block aspect-[3/1] w-full touch-none rounded-xl border-2 border-dashed border-line-strong bg-white"
          aria-label="署名欄"
        />
        {empty && <span className="pointer-events-none absolute inset-0 flex items-center justify-center text-[15px] text-subtle">ここに指またはペンで署名してください</span>}
      </div>
      <input ref={inputRef} type="hidden" name={name} />
      <div className="flex justify-end">
        <button type="button" className="btn-ghost" onClick={clear}>
          書き直す
        </button>
      </div>
    </div>
  );
}
