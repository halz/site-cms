"use client";

// ページ全体の「スタイル」「色」「余白の密度」「書体」の設定(ページごとの設定。共通のヘッダー・フッターは、表示しているページの値に従う)。
// スタイルを選ぶと、全セクションの色・余白・角・見出しの飾りがまとめて変わる(内容は変わらない)。「これまでの見た目」はいつでも選べる(戻せる)。
// 選んだ結果は、ページの左にすぐ出る。お店の色の続けた操作(色の選び・文字入力)は「元に戻す」1 回にまとめる(apply の key)
// 選択肢は 1 つだけ選ぶ組なので、ラジオグループ(radio-group.tsx)。矢印キーで動かして選べる
import { useState } from "react";
import { type LpDoc, type LpFontId, LP_FONTS, LP_PALETTE_IDS, LP_PALETTES } from "@/lp/core/doc";
import { colorReasons, LP_COLOR_REASON_TEXT } from "@/lp/core/correction";
import { setColor, setDensity, setStyle, setTheme } from "@/lp/core/edit";
import {
  brandAdjusted,
  fontStack,
  isBrandHex,
  type LpColor,
  type LpDensity,
  LP_DENSITIES,
  LP_DENSITY_IDS,
  LP_PRESET_IDS,
  LP_PRESETS,
  LP_STYLE_IDS,
  LP_STYLES,
  type LpStyleId,
  resolveTheme,
  styledColors,
} from "@/lp/core/style";
import { LP_FONT_LICENSE_PATH, LP_WEB_PLAN } from "@/lp/core/fonts";
import { RadioGroup } from "./radio-group";
import type { EditorOps } from "./sidebar";

/** 選択肢のボタンの共通の見た目(44px 以上の押せる高さ) */
const OPTION = "min-h-11 rounded-lg border px-3 py-2 text-left text-[13px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary";
const on = (active: boolean) => (active ? "border-primary bg-accent-soft ring-1 ring-primary" : "border-border hover:bg-hover");

const FONT_SAMPLE = "毎日を、ていねいに";

/** スタイルの見本の見出し(途中で切れない、1 つの語) */
const SAMPLE_HEAD = "見出し";

/** スタイルの見本(そのスタイルの色・角・書体・太さで、見出し・カード・ボタンの形を小さく描く) */
function StyleSample({ id }: { id: LpStyleId }) {
  const s = LP_STYLES[id];
  const c = styledColors(id, { kind: "style" });
  const cap = (r: number, max: number) => Math.min(r, max);
  return (
    <span className="block overflow-hidden rounded-md border border-black/10 p-2" style={{ background: c.bg, color: c.fg }} aria-hidden>
      <span className="block text-[15px] leading-tight" style={{ fontFamily: fontStack(s.fonts.head), fontWeight: s.weight.head }}>
        {SAMPLE_HEAD}
      </span>
      <span className="mt-1.5 flex items-center gap-1.5">
        <span className="block h-5 flex-1" style={{ background: c.surface, border: s.border ? `${s.border}px solid ${c.line}` : undefined, borderRadius: cap(s.radius.card, 8) }} />
        <span className="block h-5 w-8" style={{ background: c.accent, borderRadius: cap(s.radius.btn, 10) }} />
      </span>
    </span>
  );
}

/**
 * 「これまでの見た目」の見本。色は、いまの配色のまま(従来方式のページは、そのページの配色で描くのが正しい)。
 * 形を、従来の実物に合わせて、ナチュラル(塗りのカード・明朝の見出し)と見分けられるようにする(P5c。design/style-review-p5.md 5.5):
 * 見出し = ゴシック・太さ 600・字間 0.04em / カード = 塗りなし・1px の線(--lp-line)・角丸 16 / ボタン = 丸(999)・塗り / 英字ラベル = 小さな大文字(字間 0.1em・斜体なし) / 左上に「いまのまま」の札(灰色の地・--soft の文字)。
 * 見本は端末の書体のまま(この画面を開いても Web フォントを読み込まない)。「他のスタイルの見本と違う、いまの状態」の印として、点線の枠・見出し 1 つ・薄い色の帯と丸(ボタン)の 3 点を残す(デザイナーの依頼)
 */
function LegacySample({ palette }: { palette: LpDoc["theme"]["palette"] }) {
  const p = LP_PALETTES[palette];
  return (
    <span className="relative block overflow-hidden rounded-md border-2 border-dashed border-black/30 p-2 pt-5" style={{ background: p.bg, color: p.fg }} aria-hidden data-legacy-sample>
      <span className="absolute top-0 left-0 rounded-br-md bg-muted px-1.5 py-px text-[9px] leading-tight text-soft" data-legacy-badge>
        いまのまま
      </span>
      <span className="block text-[9px] leading-none font-medium uppercase not-italic" style={{ letterSpacing: "0.1em", fontFamily: LP_FONTS.sans.stack }} data-legacy-eyebrow>
        News
      </span>
      <span className="mt-1 block text-[15px] leading-tight" style={{ fontFamily: LP_FONTS.sans.stack, fontWeight: 600, letterSpacing: "0.04em" }} data-legacy-heading>
        {SAMPLE_HEAD}
      </span>
      {/* 薄い色の帯(これまでの見本にあった 3 つの目印のうち、点線の枠・見出し 1 つ・薄い色の帯と丸の「帯」。丸 = 右のボタン) */}
      <span className="mt-1.5 block h-1.5 rounded-full" style={{ background: p.surface }} data-legacy-band />
      <span className="mt-1.5 flex items-center gap-1.5">
        <span className="block h-5 flex-1" style={{ border: `1px solid ${p.line}`, borderRadius: 16 }} data-legacy-card />
        <span className="block h-5 w-8" style={{ background: p.accent, borderRadius: 999 }} />
      </span>
    </span>
  );
}

/** ページ全体のスタイル・色・密度・書体 */
export function StylePanel({ doc, ops }: { doc: LpDoc; ops: EditorOps }) {
  const style = doc.theme.style;
  return (
    <>
      <section className="space-y-2" data-style-panel>
        <h3 className="section-title">スタイル</h3>
        <RadioGroup
          label="スタイル"
          className="grid grid-cols-2 gap-1.5"
          value={style ?? "legacy"}
          onSelect={(v) => ops.apply((d) => setStyle(d, v === "legacy" ? null : v))}
          options={[
            ...LP_STYLE_IDS.map((id) => ({
              value: id as LpStyleId | "legacy",
              data: { "data-style-option": id },
              className: `${OPTION} ${on(style === id)}`,
              children: (
                <>
                  <StyleSample id={id} />
                  <span className="mt-1.5 block font-medium">{LP_STYLES[id].label}</span>
                </>
              ),
            })),
            {
              value: "legacy" as const,
              data: { "data-style-option": "legacy" },
              className: `${OPTION} ${on(style === undefined)}`,
              children: (
                <>
                  <LegacySample palette={doc.theme.palette} />
                  <span className="mt-1.5 block font-medium">これまでの見た目</span>
                </>
              ),
            },
          ]}
        />
        <p className="text-[12px] leading-relaxed text-soft">
          {style ? LP_STYLES[style].hint : "スタイルを選ぶと、色・余白・角の丸み・見出しの飾りが全部のセクションでそろいます。内容は変わりません。いつでもこの見た目に戻せます。"}
        </p>
      </section>

      {style && <ColorSection doc={doc} style={style} ops={ops} />}
      {style && <DensitySection doc={doc} style={style} ops={ops} />}
      {style ? <FontSection doc={doc} style={style} ops={ops} /> : <LegacyThemeSections doc={doc} ops={ops} />}
    </>
  );
}

// ---- 色 ----

type ColorKind = LpColor["kind"];
const COLOR_KINDS: { kind: ColorKind; label: string }[] = [
  { kind: "style", label: "スタイルの色" },
  { kind: "preset", label: "プリセット" },
  { kind: "brand", label: "お店の色" },
];

function ColorSection({ doc, style, ops }: { doc: LpDoc; style: LpStyleId; ops: EditorOps }) {
  const color: LpColor = doc.theme.color ?? { kind: "style" };
  const colors = resolveTheme(doc.theme).colors;
  const pick = (kind: ColorKind) => {
    if (kind === color.kind) return;
    // 切り替えても見た目が急に変わらないよう、お店の色の最初の値は、いま使っている色にする
    const next: LpColor = kind === "style" ? { kind: "style" } : kind === "preset" ? { kind: "preset", id: LP_STYLES[style].palette } : { kind: "brand", hex: colors.accent };
    ops.apply((d) => setColor(d, next));
  };
  return (
    <section className="space-y-2" data-color-section>
      <h3 className="section-title">色</h3>
      <RadioGroup
        label="色の決め方"
        className="grid grid-cols-3 gap-1.5"
        value={color.kind}
        onSelect={pick}
        options={COLOR_KINDS.map(({ kind, label }) => ({ value: kind, data: { "data-color-kind": kind }, className: `${OPTION} text-center leading-tight ${on(color.kind === kind)}`, children: label }))}
      />
      {color.kind === "style" && (
        <p className="flex items-center gap-2 text-[12px] leading-relaxed text-soft">
          <Swatches colors={[colors.bg, colors.surface, colors.accent]} />
          <span>{LP_STYLES[style].label}に合わせた色です。</span>
        </p>
      )}
      {color.kind === "preset" && (
        <RadioGroup
          label="プリセットの配色"
          className="grid grid-cols-1 gap-1.5"
          value={color.id}
          onSelect={(id) => ops.apply((d) => setColor(d, { kind: "preset", id }))}
          options={LP_PRESET_IDS.map((id) => ({
            value: id,
            data: { "data-preset": id },
            className: `flex items-center gap-3 ${OPTION} ${on(color.id === id)}`,
            children: (
              <>
                <Swatches colors={[LP_PRESETS[id].bg, LP_PRESETS[id].surface, LP_PRESETS[id].accent]} />
                <span className="flex-1">{LP_PRESETS[id].label}</span>
              </>
            ),
          }))}
        />
      )}
      {color.kind === "brand" && <BrandColor hex={color.hex} style={style} ops={ops} />}
    </section>
  );
}

function Swatches({ colors }: { colors: string[] }) {
  return (
    <span className="flex shrink-0 -space-x-1.5" aria-hidden>
      {colors.map((c, i) => (
        <span key={i} className="size-5 rounded-full border border-black/10" style={{ background: c }} />
      ))}
    </span>
  );
}

/** お店の色: 色の選び + 6 桁の色コード。入力した色と、使う色(文字が読める濃さに直したあと)を並べて見せ、直した理由を 1〜2 行で知らせる */
function BrandColor({ hex, style, ops }: { hex: string; style: LpStyleId; ops: EditorOps }) {
  // 打ちかけの文字(6 桁になるまで保存しない)。欄を離れたら、保存済みの色に戻す
  const [draft, setDraft] = useState<string | null>(null);
  const shown = draft ?? hex;
  const invalid = draft !== null && !isBrandHex(withHash(draft));
  const apply = (v: string) => ops.apply((d) => setColor(d, { kind: "brand", hex: v.toLowerCase() }), "style:brand");
  const adj = brandAdjusted(hex, style);
  // 色を直した理由・足した線の説明(最大 2 つ。変化が小さいときは出さない。core/correction.ts)
  const reasons = colorReasons(hex, style);
  return (
    <div className="space-y-3 rounded-lg border border-border p-3" data-brand-color>
      <div className="flex items-center gap-2">
        <input
          type="color"
          aria-label="お店の色を選ぶ"
          value={hex}
          onChange={(e) => {
            setDraft(null);
            apply(e.target.value);
          }}
          className="h-11 w-14 shrink-0 cursor-pointer rounded-md border border-border bg-transparent p-1"
        />
        <input
          className="field h-11 min-w-0 flex-1 font-mono"
          aria-label="お店の色(6 桁の色コード)"
          aria-invalid={invalid}
          inputMode="text"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          maxLength={32}
          value={shown}
          placeholder="#2e7d32"
          onChange={(e) => {
            // 貼り付けた値の前後・途中の空白(例「 #FB8C00 」)は取り除く
            const v = e.target.value.replace(/\s+/g, "");
            setDraft(v);
            if (isBrandHex(withHash(v))) apply(withHash(v));
          }}
          onBlur={() => setDraft(null)}
        />
      </div>
      {invalid && <p className="text-[12px] leading-relaxed text-warning">色コードは 6 桁で入力してください(例: #2e7d32)。</p>}
      <div className="grid grid-cols-2 gap-2 text-[12px]" data-brand-compare>
        <div className="space-y-1">
          <span className="block text-soft">入力した色</span>
          <span className="flex items-center gap-1.5">
            <span className="size-6 shrink-0 rounded-md border border-black/10" style={{ background: adj.input }} aria-hidden />
            <span className="font-mono">{adj.input}</span>
          </span>
        </div>
        <div className="space-y-1">
          <span className="block text-soft">使う色</span>
          <span className="flex items-center gap-1.5">
            <span className="size-6 shrink-0 rounded-md border border-black/10" style={{ background: adj.used }} aria-hidden />
            <span className="font-mono" data-brand-used>
              {adj.used}
            </span>
          </span>
        </div>
      </div>
      {/* 支援技術に伝える領域(role=status。画面に出しているあいだ変わらない文は、読み直されない)。領域は最初から置いて、中の文だけ出し入れする */}
      <div role="status" className={reasons.length ? "space-y-1" : "-mt-3"}>
        {reasons.map((r) => (
          <p key={r} className="text-[12px] leading-relaxed text-soft" data-brand-adjusted={r}>
            {LP_COLOR_REASON_TEXT[r]}
          </p>
        ))}
      </div>
    </div>
  );
}

const withHash = (v: string) => (v.startsWith("#") ? v : `#${v}`);

// ---- 余白の密度 ----

function DensitySection({ doc, style, ops }: { doc: LpDoc; style: LpStyleId; ops: EditorOps }) {
  const base: LpDensity = LP_STYLES[style].density;
  const current: LpDensity = doc.theme.density ?? base;
  return (
    <section className="space-y-2" data-density-section>
      <h3 className="section-title">余白の密度</h3>
      <RadioGroup
        label="余白の密度"
        className="grid grid-cols-3 gap-1.5"
        value={current}
        onSelect={(id) => ops.apply((d) => setDensity(d, id))}
        options={LP_DENSITY_IDS.map((id) => ({
          value: id,
          data: { "data-density": id },
          className: `${OPTION} text-center leading-tight ${on(current === id)}`,
          children: (
            <>
              <span className="block" aria-hidden>
                <DensityBars id={id} />
              </span>
              {LP_DENSITIES[id].label}
            </>
          ),
        }))}
      />
      <p className="text-[12px] leading-relaxed text-soft">
        {LP_STYLES[style].label}の標準は「{LP_DENSITIES[base].label}」です。セクションの上下の余白・項目の間・カードの内側が変わります。
      </p>
    </section>
  );
}

/** 密度の見本(横線の間隔) */
function DensityBars({ id }: { id: LpDensity }) {
  const gap = id === "tight" ? "gap-0.5" : id === "normal" ? "gap-1" : "gap-2";
  return (
    <span className={`mx-auto mb-1 flex w-8 flex-col ${gap}`}>
      <span className="h-0.5 rounded-full bg-current opacity-50" />
      <span className="h-0.5 rounded-full bg-current opacity-50" />
      <span className="h-0.5 rounded-full bg-current opacity-50" />
    </span>
  );
}

// ---- 書体(スタイルがあるとき: スタイルの書体 / ゴシック体 / 明朝体) ----

const STYLED_FONTS: { id: LpFontId; label: string }[] = [
  { id: "style", label: "スタイルの書体" },
  { id: "sans", label: "ゴシック体" },
  { id: "serif", label: "明朝体" },
];

function FontSection({ doc, style, ops }: { doc: LpDoc; style: LpStyleId; ops: EditorOps }) {
  const s = LP_STYLES[style];
  const stackOf = (id: LpFontId) => (id === "style" ? fontStack(s.fonts.head) : id === "sans" ? fontStack("gothic") : fontStack("mincho"));
  return (
    <section className="space-y-2" data-font-section>
      <h3 className="section-title">書体</h3>
      <RadioGroup
        label="書体"
        className="grid grid-cols-3 gap-1.5"
        value={doc.theme.font}
        onSelect={(id) => ops.apply((d) => setTheme(d, { font: id }))}
        options={STYLED_FONTS.map(({ id, label }) => ({
          value: id,
          data: { "data-font": id },
          className: `${OPTION} ${on(doc.theme.font === id)}`,
          children: (
            <>
              {/* 小さな見本は端末の書体のまま(パネルを開いただけで、5 スタイルぶんの日本語フォントを読み込まない) */}
              <span className="block text-[15px] leading-tight" style={{ fontFamily: stackOf(id) }} aria-hidden>
                あいう
              </span>
              <span className="mt-1 block text-[12px] leading-tight text-soft">{label}</span>
            </>
          ),
        }))}
      />
      <p className="text-[12px] leading-relaxed text-soft" data-font-note>
        「スタイルの書体」は、スタイルごとの{LP_WEB_PLAN[style].body ? "見出し・本文・英字" : "見出し・英字"}の専用フォント(Web フォント)で表示します。
        {LP_WEB_PLAN[style].body ? "" : "本文はお使いの端末の書体です。"}
        上の小さな見本は、お使いの端末の書体です。
      </p>
      <p className="text-[12px] leading-relaxed text-soft">
        <a href={LP_FONT_LICENSE_PATH} target="_blank" rel="noopener noreferrer" data-font-license className="underline underline-offset-2 hover:text-foreground">
          フォントのライセンス(SIL OFL 1.1)
        </a>
      </p>
    </section>
  );
}

// ---- 従来方式の配色・書体(スタイルを選んでいないとき) ----

function LegacyThemeSections({ doc, ops }: { doc: LpDoc; ops: EditorOps }) {
  const device = ["sans", "serif"] as const;
  return (
    <>
      <section className="space-y-2">
        <h3 className="section-title">配色</h3>
        <RadioGroup
          label="配色"
          className="grid grid-cols-1 gap-1.5"
          value={doc.theme.palette}
          onSelect={(id) => ops.apply((d) => setTheme(d, { palette: id }))}
          options={LP_PALETTE_IDS.map((id) => ({
            value: id,
            className: `flex items-center gap-3 ${OPTION} ${on(doc.theme.palette === id)}`,
            children: (
              <>
                <Swatches colors={[LP_PALETTES[id].bg, LP_PALETTES[id].surface, LP_PALETTES[id].accent]} />
                <span className="flex-1">{LP_PALETTES[id].label}</span>
              </>
            ),
          }))}
        />
      </section>

      <section className="space-y-2">
        <h3 className="section-title">書体</h3>
        <RadioGroup
          label="書体"
          className="grid grid-cols-2 gap-1.5"
          value={doc.theme.font === "serif" ? "serif" : "sans"}
          onSelect={(id) => ops.apply((d) => setTheme(d, { font: id }))}
          options={device.map((id) => ({
            value: id,
            className: `${OPTION} ${on(doc.theme.font === id)}`,
            children: (
              <>
                <span className="block text-[18px] leading-tight" style={{ fontFamily: LP_FONTS[id].stack }}>
                  {FONT_SAMPLE}
                </span>
                <span className="mt-1 block text-[12px] text-soft">{LP_FONTS[id].label}</span>
              </>
            ),
          }))}
        />
      </section>
    </>
  );
}
