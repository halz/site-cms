"use client";

// 画面に固定する予約・連絡ボタンの設定。左のページの帯・タブを押すか、ページ全体の「ページの構成」から開く。
// 並べる手段は、サイトの設定の連絡手段(1 か所)から選ぶ。何も選ばなければ、使えるものから自動で最大 3 つ
import { contactChoices, fixedCtaLinks, LP_FIXED_CTA_MAX, LP_FIXED_CTA_MODE_IDS, LP_FIXED_CTA_MODES, type LpData, type LpDoc } from "@/lp/core/doc";
import { setFixedCta } from "@/lp/core/edit";
import { AdminLink } from "./field-kit";
import { SelectField } from "./fields";
import type { EditorOps } from "./sidebar";

const card = (active: boolean) => `rounded-lg border px-3 py-2.5 text-left transition-colors ${active ? "border-primary bg-accent-soft ring-1 ring-primary" : "border-border hover:bg-hover"}`;

export function FixedCtaPanel({ doc, data, ops }: { doc: LpDoc; data: LpData; ops: EditorOps }) {
  const f = doc.fixedCta;
  const choices = contactChoices(data);
  const shown = fixedCtaLinks(f, data);
  const slots = Array.from({ length: LP_FIXED_CTA_MAX }, (_, k) => f.items[k] ?? "");
  const setItems = (k: number, id: string) => {
    const next = slots.map((x, j) => (j === k ? id : x)).filter(Boolean);
    ops.apply((d) => setFixedCta(d, { items: [...new Set(next)] }));
  };
  const known = new Set(choices.map((c) => c.id));
  return (
    <div className="space-y-6 p-4" data-fixed-cta-panel>
      <p className="text-[12px] leading-relaxed text-soft">スクロールしても画面に残る、予約・電話のボタンです。スマホでは画面の下に帯、パソコンでは右端のタブを出せます（編集画面では、ページの枠の下端・右端に重なって見えます）。</p>
      <section className="space-y-2">
        <h3 className="section-title">出し方</h3>
        <div className="grid gap-1.5">
          {LP_FIXED_CTA_MODE_IDS.map((id) => (
            <button key={id} type="button" aria-pressed={f.mode === id} className={card(f.mode === id)} onClick={() => ops.apply((d) => setFixedCta(d, { mode: id }))}>
              <span className="block text-[13px] font-medium">{LP_FIXED_CTA_MODES[id].label}</span>
              <span className="mt-0.5 block text-[12px] leading-relaxed text-soft">{LP_FIXED_CTA_MODES[id].hint}</span>
            </button>
          ))}
        </div>
      </section>
      {f.mode !== "none" && (
        <section className="space-y-3">
          <h3 className="section-title">並べる連絡手段</h3>
          <p className="text-[12px] leading-relaxed text-soft">
            左から順に並び、いちばん右が主なボタン（塗りつぶし）になります。何も選ばなければ、使えるものから自動で選びます。手段は、サイトの設定（<AdminLink to="shop" />）で登録します。
          </p>
          {slots.map((id, k) => (
            <SelectField
              key={k}
              label={`ボタン ${k + 1}`}
              value={id}
              options={[{ value: "", label: k === 0 ? "（自動で選ぶ）" : "（なし）" }, ...(id && !known.has(id) ? [{ value: id, label: "（登録がありません）" }] : []), ...choices.map((c) => ({ value: c.id, label: c.ok ? c.label : `${c.label}・いまは使えません` }))]}
              onChange={(v) => setItems(k, v)}
            />
          ))}
          <p className={`text-[12px] leading-relaxed ${shown.length ? "text-soft" : "text-warning"}`}>
            {shown.length ? `いま出るボタン: ${shown.map((l) => l.label).join(" / ")}` : "いま出せる連絡手段がありません。店舗情報の電話番号、サイトの設定の予約ボタンの行き先・連絡手段を登録すると出ます。"}
          </p>
        </section>
      )}
    </div>
  );
}
