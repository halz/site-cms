"use client";

// パララックスの調整(ページ全体の「レイアウト」と、メインビジュアルの「内容」の写真の下に出す)。
// 背景の写真: 写真の上に PC・スマホで見える範囲を枠で出し、見せたい所をクリック・ドラッグで選ぶ。大きさはスライダー。
// カード: 透過度と、透けた背景のぼかし。
// 変更はページの左にすぐ出る。ドラッグ・スライダーの続けた操作は「元に戻す」1 回にまとめる(apply の key)
import { useRef, useState } from "react";
import { DEFAULT_LP_PARALLAX, LP_PARALLAX_CLEAR_MAX, LP_PARALLAX_ZOOM, type LpDoc, type LpParallax, parallaxBackdrop } from "@/lib/domain/lp";
import { setParallax } from "@/lib/domain/lp-edit";
import { BACKDROP_SCREENS, type BackdropScreen, backdropScreenView, type Size } from "@/lib/domain/lp-parallax";
import { Toggle } from "./fields";
import type { EditorOps } from "./sidebar";

const SCREENS: { id: BackdropScreen; frame: string }[] = [
  { id: "pc", frame: "border-solid" },
  { id: "sp", frame: "border-dashed" },
];
/** 写真の見本の高さの上限(縦長の写真でもパネルが長くなりすぎないように) */
const PREVIEW_MAX_H = 300;

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/** パララックスの調整をまとめて出す(ページ全体の「レイアウト」で、パララックスを選んでいるとき) */
export function ParallaxSettings({ doc, ops }: { doc: LpDoc; ops: EditorOps }) {
  const src = parallaxBackdrop(doc.sections);
  return (
    <div className="space-y-5 rounded-lg border border-border p-3" data-parallax-settings>
      {src && (
        <div className="space-y-2">
          <h4 className="text-[13px] font-medium">背景の写真</h4>
          <BackdropCropper src={src} value={doc.theme.parallax} ops={ops} />
        </div>
      )}
      <div className="space-y-2">
        <h4 className="text-[13px] font-medium">カード</h4>
        <CardClearField value={doc.theme.parallax} ops={ops} />
      </div>
    </div>
  );
}

/**
 * 背景の写真の位置と大きさ。
 * 画面の形(PC は横長・スマホは縦長)で切り取られ方が変わるので、切り取る枠を直接決めるのではなく「必ず見せる所」と「大きさ」を選ぶ
 */
export function BackdropCropper({ src, value, ops }: { src: string; value: LpParallax; ops: EditorOps }) {
  const [natural, setNatural] = useState<{ src: string; size: Size } | null>(null);
  const size = natural?.src === src ? natural.size : null;
  const box = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);
  const set = (patch: Partial<LpParallax>, key: string | null) => ops.apply((d) => setParallax(d, patch), key);

  const focusAt = (clientX: number, clientY: number) => {
    const r = box.current?.getBoundingClientRect();
    if (!r || !r.width || !r.height) return;
    const focusX = Math.round(clamp01((clientX - r.left) / r.width) * 100);
    const focusY = Math.round(clamp01((clientY - r.top) / r.height) * 100);
    if (focusX !== value.focusX || focusY !== value.focusY) set({ focusX, focusY }, "parallax:focus");
  };
  const nudge = (dx: number, dy: number) =>
    set({ focusX: Math.min(100, Math.max(0, value.focusX + dx)), focusY: Math.min(100, Math.max(0, value.focusY + dy)) }, "parallax:focus");
  const isDefault = value.focusX === DEFAULT_LP_PARALLAX.focusX && value.focusY === DEFAULT_LP_PARALLAX.focusY && value.zoom === DEFAULT_LP_PARALLAX.zoom;
  // 写真の形のまま、幅いっぱい(高さは PREVIEW_MAX_H まで)に出す
  const ratio = size ? size.w / size.h : 16 / 10;

  return (
    <div className="space-y-3">
      <div
        ref={box}
        role="group"
        tabIndex={0}
        aria-label="背景の写真で必ず見せる所。クリック・ドラッグか、矢印キーで動かせます"
        aria-describedby="lp-backdrop-focus"
        className="relative mx-auto cursor-crosshair touch-none overflow-hidden rounded-md bg-muted outline-offset-2 select-none focus-visible:outline-2 focus-visible:outline-primary"
        style={{ aspectRatio: `${ratio}`, width: `min(100%, ${Math.round(PREVIEW_MAX_H * ratio)}px)` }}
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          e.preventDefault();
          e.currentTarget.focus();
          e.currentTarget.setPointerCapture(e.pointerId);
          dragging.current = true;
          focusAt(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => dragging.current && focusAt(e.clientX, e.clientY)}
        onPointerUp={() => (dragging.current = false)}
        onPointerCancel={() => (dragging.current = false)}
        onKeyDown={(e) => {
          const step = e.shiftKey ? 10 : 1;
          const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
          if (!d) return;
          e.preventDefault();
          nudge(d[0], d[1]);
        }}
        data-backdrop-cropper
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- アップロードした写真の見本(実際の大きさが要るので img で読む) */}
        <img
          key={src}
          src={src}
          alt=""
          draggable={false}
          className="pointer-events-none size-full object-fill"
          ref={(el) => {
            if (el?.complete && el.naturalWidth && natural?.src !== src) setNatural({ src, size: { w: el.naturalWidth, h: el.naturalHeight } });
          }}
          onLoad={(e) => setNatural({ src, size: { w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight } })}
        />
        {size &&
          SCREENS.map(({ id, frame }) => {
            const r = backdropScreenView(size, id, value);
            return (
              <span
                key={id}
                className={`pointer-events-none absolute rounded-[3px] border-2 border-white ${frame} shadow-[0_0_0_1px_rgb(0_0_0/0.45),inset_0_0_0_1px_rgb(0_0_0/0.25)]`}
                style={{ left: `${r.x * 100}%`, top: `${r.y * 100}%`, width: `${r.w * 100}%`, height: `${r.h * 100}%` }}
                data-backdrop-frame={id}
              >
                <span className={`absolute ${id === "pc" ? "top-1 left-1" : "right-1 bottom-1"} rounded-full bg-black/60 px-1.5 py-0.5 text-[10px] leading-none whitespace-nowrap text-white`}>
                  {BACKDROP_SCREENS[id].label}
                </span>
              </span>
            );
          })}
        <span
          className="pointer-events-none absolute size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-primary shadow-[0_0_0_1px_rgb(0_0_0/0.5),0_2px_6px_rgb(0_0_0/0.4)]"
          style={{ left: `${value.focusX}%`, top: `${value.focusY}%` }}
          aria-hidden
          data-backdrop-focus
        />
      </div>
      <p id="lp-backdrop-focus" className="text-[12px] leading-relaxed text-soft">
        見せたい所をクリック・ドラッグしてください（いまは 横 {value.focusX}%・縦 {value.focusY}%）。実線が PC、点線がスマホで最初に見える範囲です。選んだ所は、どの画面でも必ず見えます。
      </p>

      <label className="block space-y-1">
        <span className="flex items-baseline justify-between text-[13px]">
          <span>大きさ</span>
          <span className="text-[12px] text-soft tabular-nums">{value.zoom}%</span>
        </span>
        <input
          type="range"
          min={LP_PARALLAX_ZOOM.min}
          max={LP_PARALLAX_ZOOM.max}
          step={5}
          value={value.zoom}
          onChange={(e) => set({ zoom: Number(e.target.value) }, "parallax:zoom")}
          className="w-full accent-[var(--accent)]"
          aria-valuetext={`${value.zoom}%`}
          data-backdrop-zoom
        />
        <span className="block text-[12px] leading-relaxed text-soft">100% で写真が画面いっぱいになります。上げると、選んだ所を中心に拡大して切り取ります。</span>
      </label>

      <button type="button" className="btn-ghost" disabled={isDefault} onClick={() => set({ focusX: DEFAULT_LP_PARALLAX.focusX, focusY: DEFAULT_LP_PARALLAX.focusY, zoom: DEFAULT_LP_PARALLAX.zoom }, null)}>
        位置と大きさを元に戻す
      </button>
    </div>
  );
}

/** カードの透過度と、透けた背景のぼかし */
export function CardClearField({ value, ops }: { value: LpParallax; ops: EditorOps }) {
  const set = (patch: Partial<LpParallax>, key: string | null) => ops.apply((d) => setParallax(d, patch), key);
  return (
    <div className="space-y-3">
      <label className="block space-y-1">
        <span className="flex items-baseline justify-between text-[13px]">
          <span>カードの透過度</span>
          <span className="text-[12px] text-soft tabular-nums">{value.cardClear === 0 ? "透けない" : `${value.cardClear}%`}</span>
        </span>
        <input
          type="range"
          min={0}
          max={LP_PARALLAX_CLEAR_MAX}
          step={5}
          value={value.cardClear}
          onChange={(e) => set({ cardClear: Number(e.target.value) }, "parallax:clear")}
          className="w-full accent-[var(--accent)]"
          aria-valuetext={value.cardClear === 0 ? "透けない" : `${value.cardClear}%`}
          data-card-clear
        />
        <span className="block text-[12px] leading-relaxed text-soft">カードの地の色を透かして、後ろの背景を見せます。ボタン・文字・中の小さなカードは透けません。</span>
      </label>
      {value.cardClear > 0 && (
        <Toggle
          label="透けた背景をぼかす"
          checked={value.cardBlur}
          onChange={(v) => set({ cardBlur: v }, null)}
          hint="すりガラスのようにして、文字を読みやすくします。オフにすると、写真がそのまま透けて見えます"
        />
      )}
    </div>
  );
}
