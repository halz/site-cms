// 複数ページのサイトのフッター(ページ間のナビのとき)。中身の量で 4 つの形に自動で切り替わる(core/site.ts の footerForm):
//   rich(店舗情報・ページ一覧・SNS の 3 つ)/ split(2 つ)/ simple(1 つ)/ name(店名だけ)
// 1 ページだけのサイトは、これまでの LpFooter(section-kit.tsx)のまま。サーバーでもブラウザでも描ける(フックを使わない)。
// 色は配色の変数(--lp-*)から。補助の文字は、文字色を地(--lp-surface)に 72% 混ぜた色(5 配色すべてで 4.5:1 以上。テストで確かめている)
import type { ReactNode } from "react";
import { phoneDigits } from "@/lp/core/phone";
import { footerForm, type LpFooterContent } from "@/lp/core/site";

/** 補助の文字の色(文字色を地に混ぜる割合は、ui/__tests__/footer.test.ts で配色ごとのコントラストを確かめている) */
export const FOOTER_MUTED_MIX = 72;
const muted = "text-[color-mix(in_srgb,var(--lp-fg)_72%,var(--lp-surface))]";
const heading = `mb-1.5 text-[11px] leading-none tracking-[0.14em] uppercase ${muted}`;
const link = "underline decoration-(--lp-line) decoration-1 underline-offset-4 hover:decoration-current";

function Instagram() {
  return (
    <svg viewBox="0 0 24 24" className="size-[22px]" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="3.5" y="3.5" width="17" height="17" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.2" cy="6.8" r="0.6" fill="currentColor" />
    </svg>
  );
}

export function LpSiteFooter({ content: c }: { content: LpFooterContent }) {
  const form = footerForm(c);
  const hasInfo = Boolean(c.address || c.phone || c.hours);
  const tel = phoneDigits(c.phone);

  const brand = (
    <div>
      {c.name && <p className="text-[18px] leading-normal font-semibold tracking-[0.05em]">{c.name}</p>}
      {c.note && <p className={`${c.name ? "mt-1" : ""} ${muted}`}>{c.note}</p>}
    </div>
  );
  const info = hasInfo && (
    <div className={form === "simple" ? "mt-2" : "mt-3"}>
      {c.address && <p className="whitespace-pre-line">{c.address}</p>}
      {c.phone && (
        <p>
          {tel ? (
            <a href={`tel:${tel}`} className="inline-flex min-h-11 items-center text-[16px] tracking-[0.04em] tabular-nums">
              <span className="sr-only">電話 </span>
              {c.phone}
            </a>
          ) : (
            <span className="tabular-nums">{c.phone}</span>
          )}
        </p>
      )}
      {c.hours && <p className={`${muted} tabular-nums`}>営業時間 {c.hours}</p>}
    </div>
  );
  const many = (c.pages?.length ?? 0) > 5;
  const pages = c.pages && (
    <nav aria-label="ページ一覧">
      {form !== "simple" && <p className={heading}>ページ</p>}
      <ul className={form === "simple" ? "flex flex-wrap justify-center gap-x-4" : `grid grid-cols-2 gap-x-4 @3xl:block ${many ? "@3xl:columns-2 @3xl:gap-x-4" : ""}`}>
        {c.pages.map((p) => (
          <li key={p.id} className="break-inside-avoid">
            <a href={p.href} aria-current={p.current ? "page" : undefined} className={`inline-flex min-h-11 items-center text-[14px] ${link} ${p.current ? "font-semibold" : ""}`}>
              {p.label}
              {p.draft && <span className="ml-1.5 rounded-full border border-current px-2 text-[11px] leading-[1.6] font-normal opacity-85">未公開</span>}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
  const sns = c.sns.length > 0 && (
    <div>
      {form !== "simple" && <p className={heading}>SNS</p>}
      <ul className={`flex flex-wrap gap-2 ${form === "simple" ? "justify-center" : ""}`}>
        {c.sns.map((s) => (
          <li key={s.kind}>
            {s.kind === "instagram" ? (
              <a href={s.href} target="_blank" rel="noopener noreferrer" aria-label={`${s.label}（新しいタブで開きます）`} className="inline-flex size-11 items-center justify-center rounded-full border border-(--lp-line)">
                <Instagram />
              </a>
            ) : (
              <a href={s.href} target="_blank" rel="noopener noreferrer" aria-label={`${s.label}（新しいタブで開きます）`} className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full border border-(--lp-line) px-3.5 text-[13px] leading-none">
                {s.label}
              </a>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
  const copy = c.name && <p className={`text-[12px] ${muted}`}>© {c.name}</p>;

  let body: ReactNode;
  if (form === "rich") {
    body = (
      <>
        <div className="grid gap-7 @3xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1fr)] @3xl:gap-10">
          <div>
            {brand}
            {info}
          </div>
          {pages}
          {sns}
        </div>
        <div className="mt-7 border-t border-(--lp-line) pt-5 @3xl:mt-8">{copy}</div>
      </>
    );
  } else if (form === "split") {
    // 左 = 店名 + 店舗情報(店舗情報が無ければ 店名 + ページ一覧)。右 = 残り
    const left = hasInfo ? (
      <div>
        {brand}
        {info}
      </div>
    ) : (
      <div>
        {brand}
        <div className="mt-3">{pages}</div>
      </div>
    );
    const right = hasInfo ? (
      <>
        {pages}
        {sns}
      </>
    ) : (
      sns
    );
    body = (
      <>
        <div className="grid gap-6 @3xl:grid-cols-2 @3xl:gap-10">
          {left}
          <div className="space-y-5">{right}</div>
        </div>
        <div className="mt-7 border-t border-(--lp-line) pt-5 @3xl:mt-8">{copy}</div>
      </>
    );
  } else if (form === "simple") {
    body = (
      <div className="mx-auto max-w-[480px] text-center">
        {brand}
        {info}
        {pages && <div className="mt-1.5">{pages}</div>}
        {sns && <div className="mt-2">{sns}</div>}
        {copy && <div className="mt-3">{copy}</div>}
      </div>
    );
  } else {
    body = (
      <div className="text-center">
        {c.note && <p className={muted}>{c.note}</p>}
        {copy || (c.note ? null : brand)}
      </div>
    );
  }

  const pad = form === "rich" ? "py-10 @3xl:py-14" : form === "split" ? "py-9 @3xl:py-12" : form === "simple" ? "py-8 @3xl:py-10" : "py-6 @3xl:py-7";
  return (
    <footer data-lp-footer={form} className="flex min-h-24 flex-col justify-center border-t border-(--lp-line) bg-(--lp-surface) text-[13px] leading-[1.8] text-(--lp-fg) @3xl:min-h-28">
      <div className={`mx-auto w-full max-w-5xl px-6 @3xl:px-10 ${pad}`}>{body}</div>
    </footer>
  );
}
