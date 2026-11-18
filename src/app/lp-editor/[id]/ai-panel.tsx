"use client";

import { useId, useState, useTransition } from "react";
import { SparkleIcon } from "@/components/lp/editor-icons";
import { type LpData, type LpSection, LP_SECTIONS, type LpTheme } from "@/lib/domain/lp";
import { LP_AI_INSTRUCTION_MAX, LP_AI_QUICK_PROMPTS, textParts } from "@/lib/domain/lp-ai";
import { aiSuggest } from "./ai-actions";
import { type Device, SectionThumb } from "./thumb";

export type AiInfo = { remaining: number | null; provider: string; model: string };

/**
 * サイドバーの「AI」タブ。選んだセクション(または 1 か所の文章)について 3 つの案を作り、縮小表示で選ぶ。
 * 選んだ案は、元に戻す 1 回分として反映する(下書きの保存はいつもの自動保存)
 */
export function AiPanel({
  pageId,
  section,
  data,
  theme,
  device,
  info,
  initialPart,
  onApply,
}: {
  pageId: number;
  section: LpSection;
  data: LpData;
  theme: LpTheme;
  device: Device;
  info: AiInfo;
  initialPart: string | null;
  onApply: (next: LpSection) => void;
}) {
  const id = useId();
  const parts = textParts(section);
  const [part, setPart] = useState<string | null>(initialPart);
  const [instruction, setInstruction] = useState("");
  const [result, setResult] = useState<{ summary: string; section: LpSection }[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [remaining, setRemaining] = useState(info.remaining);
  const [pending, start] = useTransition();

  // ページ上で別の文章をクリックしたら、「直す場所」もそこに合わせる(描画中に前回の値と比べて合わせる)
  const [prevInitial, setPrevInitial] = useState(initialPart);
  if (prevInitial !== initialPart) {
    setPrevInitial(initialPart);
    setPart(initialPart);
  }

  const ask = (text: string) =>
    start(async () => {
      setError(null);
      setResult(null);
      const r = await aiSuggest(pageId, { section, part, instruction: text });
      if ("error" in r) setError(r.error);
      else {
        setResult(r.proposals);
        setRemaining(r.remaining);
      }
    });

  const out = remaining === 0;
  return (
    <div className="space-y-4">
      <p className="text-[12px] leading-relaxed text-soft">
        AI に「{LP_SECTIONS[section.type].label}」の案を 3 つ作ってもらい、選んで反映します。写真・リンク先・載せるメニュー・期間は変わりません。一覧の項目は、増やしたり消したりせず言い回しだけを直します。
        {section.type === "voices" && " お客様の声は、ご感想そのものは AI で書き換えません（見出しだけ）。"}
      </p>

      <div>
        <label className="label" htmlFor={`${id}-part`}>
          直す場所
        </label>
        <select id={`${id}-part`} className="field" value={part ?? ""} onChange={(e) => setPart(e.target.value || null)}>
          <option value="">このセクション全体（文章・デザイン）</option>
          {parts.map((p) => (
            <option key={p.path} value={p.path}>
              {p.label}だけ
            </option>
          ))}
        </select>
      </div>

      <div>
        <label className="label" htmlFor={`${id}-ins`}>
          どう直しますか
        </label>
        <textarea
          id={`${id}-ins`}
          className="field"
          rows={3}
          maxLength={LP_AI_INSTRUCTION_MAX}
          value={instruction}
          onChange={(e) => setInstruction(e.target.value)}
          placeholder="例: 3 月末までカラー 20% オフを目立たせて"
        />
        <div className="mt-2 flex flex-wrap gap-1.5">
          {LP_AI_QUICK_PROMPTS.map((q) => (
            <button key={q} type="button" className="chip border border-border bg-card hover:bg-hover" disabled={pending || out} onClick={() => (setInstruction(q), ask(q))}>
              {q}
            </button>
          ))}
        </div>
      </div>

      <button type="button" className="btn-primary w-full" disabled={pending || out || !instruction.trim()} onClick={() => ask(instruction)}>
        <SparkleIcon />
        {pending ? "AI が考えています…" : "3 つの案を作る"}
      </button>
      <p className="text-[11px] leading-relaxed text-subtle">
        接続先: {info.provider}（{info.model}）
        {remaining !== null && ` ・ 今月あと ${remaining} 回`}
      </p>
      {error && <p className="text-[12px] leading-relaxed text-danger">{error}</p>}
      {out && !error && <p className="text-[12px] text-danger">今月の AI 編集の上限に達しました。</p>}

      {result && (
        <div className="space-y-4 border-t border-border pt-4">
          <p className="text-[12px] text-soft">案をクリックすると、ページに反映します（「元に戻す」で戻せます）。</p>
          {result.map((r, i) => (
            <SectionThumb key={i} section={r.section} data={data} theme={theme} device={device} label={`案 ${i + 1}: ${r.summary}`} onClick={() => onApply(r.section)} />
          ))}
        </div>
      )}
    </div>
  );
}
