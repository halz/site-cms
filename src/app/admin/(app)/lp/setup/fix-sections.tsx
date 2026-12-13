import { Tag } from "@/lp/host/ui";
import { sectionDef, type LpDoc } from "@/lp/core/doc";
import { needsFix, type FixItem } from "@/lp/core/needs";
import { SETUP_SOURCE_LABEL, type EmptiedRow, type FilledRow } from "@/lp/core/setup-ai";

/** 一覧の 1 行(印は、色だけでなく、文字と記号でも分かる) */
function Mark({ kind }: { kind: FixItem["kind"] }) {
  return kind === "empty" ? (
    <Tag tone="amber">
      <span aria-hidden>! </span>ここを入れてください
    </Tag>
  ) : (
    <Tag tone="blue">見本の文</Tag>
  );
}

/** 材料から入れた欄の印(色だけでなく、記号と文字でも分かる。この画面だけ) */
function SourceMark({ source }: { source: FilledRow["source"] }) {
  return (
    <Tag tone="green" className="font-bold">
      <span aria-hidden>✓ </span>
      {SETUP_SOURCE_LABEL[source]}
    </Tag>
  );
}

/**
 * 手順 3 の、ページの上から順の確認。セクションごとに見出しと行(項目の名前・いまの内容・印)。
 * 直す所のないセクションは「直す所はありません」の 1 行。非表示のセクションは出さない(公開されないため)
 */
export function FixSections({ doc, made = [], extraEmpty = [] }: { doc: LpDoc; made?: readonly FilledRow[]; extraEmpty?: readonly EmptiedRow[] }) {
  const fix = needsFix(doc);
  const visible = doc.sections.filter((s) => !s.hidden);
  return (
    <div className="space-y-3" data-testid="fix-sections">
      {visible.map((s) => {
        const items = fix.all.filter((f) => f.sectionId === s.id);
        const filled = made.filter((m) => m.sectionId === s.id);
        const extra = extraEmpty.filter((m) => m.sectionId === s.id);
        return (
          <section key={s.id} aria-labelledby={`fix-h-${s.id}`} className="card overflow-hidden" data-section={s.type}>
            <h4 id={`fix-h-${s.id}`} className="border-b border-border bg-muted px-4 py-2 text-[13px] font-semibold">
              {sectionDef(s.type).label}
            </h4>
            <ul>
              {filled.map((m) => (
                <li key={`${m.sectionId}\0${m.path}`} data-row="filled" data-source={m.source} className="flex flex-wrap items-start gap-x-3 gap-y-1.5 border-b border-border px-4 py-3">
                  <span className="w-full shrink-0 text-[13px] font-medium md:w-[12.5rem]">{m.name}</span>
                  <span className="w-full text-[13px] break-words text-soft md:w-auto md:min-w-0 md:flex-1">{m.text}</span>
                  <SourceMark source={m.source} />
                </li>
              ))}
              {extra.map((m) => (
                <li key={`${m.sectionId}\0${m.path}`} data-row="empty" data-emptied="1" className="flex flex-wrap items-start gap-x-3 gap-y-1.5 border-b border-border px-4 py-3">
                  <span className="w-full shrink-0 text-[13px] font-medium md:w-[12.5rem]">{m.name}</span>
                  <span className="w-full text-[13px] break-words text-soft md:w-auto md:min-w-0 md:flex-1">(空です)</span>
                  <Mark kind="empty" />
                </li>
              ))}
              {items.length === 0 && extra.length === 0 ? (
                <li className="px-4 py-3 text-[13px] text-soft" data-row="none">
                  直す所はありません
                </li>
              ) : (
                items.map((f) => (
                  <li key={`${f.sectionId}\0${f.path}`} data-row={f.kind} className="flex flex-wrap items-start gap-x-3 gap-y-1.5 border-b border-border px-4 py-3 last:border-b-0">
                    <span className="w-full shrink-0 text-[13px] font-medium md:w-[12.5rem]">{f.name}</span>
                    <span className="w-full text-[13px] break-words text-soft md:w-auto md:min-w-0 md:flex-1">{f.kind === "sample" ? f.excerpt : "(空です)"}</span>
                    <Mark kind={f.kind} />
                  </li>
                ))
              )}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
