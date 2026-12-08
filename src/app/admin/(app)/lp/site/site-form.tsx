"use client";

import { type ComponentProps, useActionState, useId, useState } from "react";
import { FormError, SubmitButton, Tag } from "@/lp/host/ui";
import type { LpData, LpDoc } from "@/lp/core/doc";
import { hasShopHours, hoursText, LP_FOOTER_NOTE_MAX, LP_NAV_LABEL_MAX, LP_NAV_MAX, type LpNavPage, type LpSite, navFit, pageRef, parsePageRef, resolveFooter, resolveNav, shortTitle } from "@/lp/core/site";
import { LpHeader } from "@/lp/ui/lp-header";
import { LpSiteFooter } from "@/lp/ui/lp-footer";
import { LpRoot } from "@/lp/ui/lp-view";
import { type LpSiteFormState, saveLpSiteAction } from "./actions";

export type SitePreview = {
  theme: LpDoc["theme"];
  header: ComponentProps<typeof LpHeader>["header"];
  view: ComponentProps<typeof LpHeader>["view"];
  homeId: number;
  data: LpData;
};

const BTN = "btn-secondary h-11! min-w-11 px-3! text-[13px]!";

/** 文字数(見た目の 1 文字) */
const count = (s: string) => Array.from(s).length;

export function SiteForm({ tab, site, pages, canEdit, preview }: { tab: "nav" | "footer"; site: LpSite; pages: LpNavPage[]; canEdit: boolean; preview: SitePreview | null }) {
  const [state, action] = useActionState<LpSiteFormState, FormData>(saveLpSiteAction, null);
  const [draft, setDraft] = useState<LpSite>(site);
  const [base, setBase] = useState<LpSite>(site);
  // 保存すると、サーバーが整えた値に入れ替わる(別の人の変更も入る)
  const saved = JSON.stringify(site);
  const [syncedWith, setSyncedWith] = useState(saved);
  if (syncedWith !== saved) {
    setSyncedWith(saved);
    setDraft(site);
    setBase(site);
  }
  const dirty = JSON.stringify(draft) !== JSON.stringify(base);
  const nav = (patch: Partial<LpSite["nav"]>) => setDraft((d) => ({ ...d, nav: { ...d.nav, ...patch } }));
  const foot = (patch: Partial<LpSite["footer"]>) => setDraft((d) => ({ ...d, footer: { ...d.footer, ...patch } }));

  return (
    <form action={action} className="space-y-5" data-lp-site-form>
      <input type="hidden" name="base" value={JSON.stringify(base)} />
      <input type="hidden" name="next" value={JSON.stringify(draft)} />
      <fieldset disabled={!canEdit} className="space-y-5">
        {tab === "nav" ? <NavTab draft={draft} pages={pages} onChange={nav} /> : <FooterTab draft={draft} onChange={foot} data={preview?.data ?? null} />}
        <Preview tab={tab} draft={draft} pages={pages} preview={preview} />
      </fieldset>
      <FormError message={state?.error} />
      {state?.ok && !dirty && (
        <p role="status" className="text-[13px] text-success">
          {state.ok}
        </p>
      )}
      {canEdit ? (
        <div className="sticky bottom-0 -mx-4 flex items-center gap-3 border-t border-border bg-card px-4 py-3 lg:-mx-6 lg:px-6">
          <SubmitButton className="btn-primary h-11! px-6! text-[14px]!" pendingText="保存中…" disabled={!dirty}>
            保存
          </SubmitButton>
          <span className="text-[12px] text-soft" aria-live="polite">
            {dirty ? "保存していない変更があります" : "保存済み"}
          </span>
        </div>
      ) : (
        <p className="text-[12px] text-subtle">ナビ・フッターの変更は、LP を公開できる人だけができます（設定 → 権限）。</p>
      )}
    </form>
  );
}

// ---- ナビ ----

function NavTab({ draft, pages, onChange }: { draft: LpSite; pages: LpNavPage[]; onChange: (p: Partial<LpSite["nav"]>) => void }) {
  const kindId = useId();
  const byId = new Map(pages.map((p) => [p.id, p]));
  const home = pages.find((p) => p.isHome) ?? null;
  const items = draft.nav.items;
  const inNav = new Set(items.map((i) => i.to));
  const rest = pages.filter((p) => !p.isHome && !inNav.has(pageRef(p.id)));
  const full = items.length >= LP_NAV_MAX;
  const setItems = (next: typeof items) => onChange({ items: next });
  const move = (i: number, d: number) => {
    const next = [...items];
    const j = i + d;
    if (j < 0 || j >= next.length) return;
    [next[i], next[j]] = [next[j], next[i]];
    setItems(next);
  };
  // 同じ名前のページがあると、メニューで見分けられない
  const effective = [home ? draft.nav.homeLabel : null, ...items.map((it) => (it.label.trim() || shortTitle(byId.get(parsePageRef(it.to) ?? 0)?.title ?? "")))].filter((l): l is string => !!l);
  const dup = effective.filter((l, i) => effective.indexOf(l) !== i);

  return (
    <>
      <section className="card space-y-3" aria-labelledby={`${kindId}-h`}>
        <h2 id={`${kindId}-h`} className="section-title">
          ヘッダーのメニュー
        </h2>
        <div role="radiogroup" aria-labelledby={`${kindId}-h`} className="grid gap-2">
          {(
            [
              ["pages", "ページどうしのリンク", "公開しているページが 2 つ以上のとき、ヘッダーのメニューから、ほかのページへ移れます（おすすめ）。1 つだけのときは、いままでどおりです。"],
              ["anchors", "ページの中のリンク", "ほかのページへのリンクは出しません。各ページのヘッダーの設定にある、ページ内のリンクを使います。"],
            ] as const
          ).map(([id, label, hint]) => (
            <label key={id} className={`flex min-h-11 cursor-pointer items-start gap-3 rounded-lg border px-3 py-2.5 ${draft.nav.kind === id ? "border-primary bg-accent-soft/50" : "border-border hover:bg-hover"}`}>
              <input type="radio" name="navKind" value={id} checked={draft.nav.kind === id} onChange={() => onChange({ kind: id })} className="mt-1 size-4 accent-[var(--accent)]" />
              <span>
                <span className="block text-[14px] font-medium">{label}</span>
                <span className="mt-0.5 block text-[12px] leading-relaxed text-soft">{hint}</span>
              </span>
            </label>
          ))}
        </div>
      </section>

      {draft.nav.kind === "pages" && (
        <section className="card space-y-3">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="section-title mb-0">メニューに出すページ</h2>
            <span className="text-[12px] text-soft tabular-nums">ホーム + {items.length} / {LP_NAV_MAX}</span>
          </div>
          <p className="text-[12px] leading-relaxed text-soft">ホームは、いつも先頭に出ます。お客様に見えるのは、公開しているページだけです。名前は全角 {LP_NAV_LABEL_MAX} 字までです。</p>

          <ul className="space-y-2" data-nav-items>
            <li className="rounded-lg border border-border p-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[13px] font-medium">{home ? home.title : "ホーム（まだ指定されていません）"}</span>
                <Tag tone="blue">ホーム</Tag>
                {home && !home.published && <Tag tone="amber">未公開</Tag>}
              </div>
              <NameInput label="ホームの名前" value={draft.nav.homeLabel} placeholder="ホーム" onChange={(v) => onChange({ homeLabel: v })} />
              {!home && <p className="mt-1 text-[12px] text-soft">ページの「ホームに指定」をすると、ここが先頭に出ます。</p>}
            </li>
            {items.map((it, i) => {
              const p = byId.get(parsePageRef(it.to) ?? 0);
              return (
                <li key={it.to} className="rounded-lg border border-border p-3" data-nav-item={it.to}>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`min-w-0 flex-1 truncate text-[13px] font-medium ${p ? "" : "text-subtle"}`}>{p ? p.title : "削除されたページ"}</span>
                    {p && !p.published && <Tag tone="amber">未公開</Tag>}
                    {!p && <Tag>お客様には出ません</Tag>}
                  </div>
                  <NameInput label={`${p?.title ?? "削除されたページ"}の名前`} value={it.label} placeholder={p ? shortTitle(p.title) : ""} onChange={(v) => setItems(items.map((x, j) => (j === i ? { ...x, label: v } : x)))} />
                  {p && !p.published && <p className="mt-1 text-[12px] text-soft">公開するまで、メニューには出ません（並びは保たれます）。</p>}
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <button type="button" className={BTN} aria-label={`${p?.title ?? "削除されたページ"}を上へ`} disabled={i === 0} onClick={() => move(i, -1)}>
                      ↑ 上へ
                    </button>
                    <button type="button" className={BTN} aria-label={`${p?.title ?? "削除されたページ"}を下へ`} disabled={i === items.length - 1} onClick={() => move(i, 1)}>
                      ↓ 下へ
                    </button>
                    <button type="button" className={`${BTN} ml-auto`} aria-label={`${p?.title ?? "削除されたページ"}をメニューから外す`} onClick={() => setItems(items.filter((_, j) => j !== i))}>
                      外す
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>

          {dup.length > 0 && <p className="banner-warning">同じ名前のページがあります（{[...new Set(dup)].map((d) => `「${d}」`).join("")}）。お客様が見分けられるよう、名前を変えてください。</p>}

          {rest.length > 0 && (
            <div className="space-y-2 border-t border-border pt-3">
              <h3 className="text-[13px] font-medium">メニューに出していないページ</h3>
              <ul className="space-y-1.5" data-nav-rest>
                {rest.map((p) => (
                  <li key={p.id} className="flex items-center gap-2">
                    <span className="min-w-0 flex-1 truncate text-[13px]">{p.title}</span>
                    {!p.published && <Tag tone="amber">未公開</Tag>}
                    <button type="button" className={BTN} disabled={full} aria-label={`${p.title}をメニューに追加`} onClick={() => setItems([...items, { to: pageRef(p.id), label: "" }])}>
                      追加
                    </button>
                  </li>
                ))}
              </ul>
              {full && <p className="text-[12px] text-soft">メニューには、ホームのほかに {LP_NAV_MAX} ページまで出せます。</p>}
            </div>
          )}

          <label className="flex min-h-11 cursor-pointer items-center gap-3 border-t border-border pt-3 text-[14px]">
            <input type="checkbox" checked={draft.nav.autoAdd} onChange={(e) => onChange({ autoAdd: e.target.checked })} className="size-4 accent-[var(--accent)]" />
            <span>
              初めて公開したページを、自動でメニューの最後に足す
              <span className="block text-[12px] text-soft">足したときは、公開した画面でお知らせします。いっぱいのときは足しません。</span>
            </span>
          </label>
        </section>
      )}
    </>
  );
}

function NameInput({ label, value, placeholder, onChange }: { label: string; value: string; placeholder: string; onChange: (v: string) => void }) {
  const id = useId();
  const n = count(value);
  return (
    <div className="mt-2">
      <label htmlFor={id} className="mb-1 flex items-baseline justify-between text-[12px] text-soft">
        <span>メニューでの名前{placeholder ? "（空なら「" + placeholder + "」）" : ""}</span>
        <span className="tabular-nums" aria-hidden>
          {n} / {LP_NAV_LABEL_MAX}
        </span>
      </label>
      <input id={id} aria-label={label} className="field h-11" value={value} placeholder={placeholder} onChange={(e) => onChange(Array.from(e.target.value).slice(0, LP_NAV_LABEL_MAX).join(""))} />
    </div>
  );
}

// ---- フッター ----

function FooterTab({ draft, onChange, data }: { draft: LpSite; onChange: (p: Partial<LpSite["footer"]>) => void; data: LpData | null }) {
  const noteId = useId();
  const f = draft.footer;
  const hasHours = data ? hasShopHours(data.shop) : false;
  const hasSns = Boolean(data?.instagram?.profileUrl);
  const rows: { key: "pages" | "hours" | "sns"; label: string; hint: string }[] = [
    { key: "pages", label: "ページの一覧", hint: draft.nav.kind === "pages" ? "公開しているページが 2 つ以上のときに出ます。" : "メニューが「ページの中のリンク」のときは出ません。" },
    { key: "hours", label: "営業時間", hint: data ? (hasHours ? `店舗情報のとおり出します（${hoursText(data.shop)}）` : "店舗情報に営業時間が入っていないため、出ません（設定 → 店舗情報）。") : "店舗情報の営業時間を出します。" },
    { key: "sns", label: "Instagram", hint: hasSns ? "お店の Instagram へのリンクを出します。" : "Instagram が未設定のため、出ません（設定 → Instagram 連携）。" },
  ];
  return (
    <section className="card space-y-3">
      <h2 className="section-title">フッターに出すもの</h2>
      <p className="text-[12px] leading-relaxed text-soft">店名・住所・電話は、「設定 → 店舗情報」のとおり自動で入ります。出すものの数に合わせて、並べ方は自動で変わります。</p>
      <ul className="space-y-1.5">
        {rows.map((r) => (
          <li key={r.key}>
            <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border border-border px-3 py-2 text-[14px] hover:bg-hover">
              <input type="checkbox" checked={f[r.key]} onChange={(e) => onChange({ [r.key]: e.target.checked })} className="size-4 accent-[var(--accent)]" />
              <span>
                {r.label}
                <span className="block text-[12px] text-soft">{r.hint}</span>
              </span>
            </label>
          </li>
        ))}
      </ul>
      <div>
        <label htmlFor={noteId} className="mb-1 flex items-baseline justify-between text-[13px] font-medium">
          <span>ひとこと（任意）</span>
          <span className="text-[12px] font-normal text-soft tabular-nums" aria-hidden>
            {count(f.note)} / {LP_FOOTER_NOTE_MAX}
          </span>
        </label>
        <input id={noteId} className="field h-11" value={f.note} placeholder="例: ご予約はお電話でも承ります" onChange={(e) => onChange({ note: Array.from(e.target.value).slice(0, LP_FOOTER_NOTE_MAX).join("") })} />
        <p className="mt-1 text-[12px] text-soft">店名の下に出ます。店舗情報が空でも、ひとことがあればフッターを出します。</p>
      </div>
    </section>
  );
}

// ---- 見た目の確認(実物と同じ部品) ----

function Preview({ tab, draft, pages, preview }: { tab: "nav" | "footer"; draft: LpSite; pages: LpNavPage[]; preview: SitePreview | null }) {
  if (!preview) return <p className="text-[12px] text-subtle">ページを作ると、ここに見た目が出ます。</p>;
  // 下書きのページも並べる(「未公開」の札つき)。ページの中のリンクを選んでいても、ここではページどうしのリンクで見せる
  const resolved = resolveNav({ ...draft, nav: { ...draft.nav, kind: "pages" } }, pages, preview.homeId, { preview: true });
  const navView = { ...resolved, mode: "pages" as const };
  const footer = resolveFooter(draft.footer, navView, { shop: preview.data.shop, instagram: preview.data.instagram });
  const fit = navFit(navView.items.map((i) => i.label));
  return (
    <section className="card space-y-2" aria-label="見た目の確認">
      <h2 className="section-title">見た目の確認</h2>
      <div className="overflow-clip rounded-lg border border-border" data-site-preview={tab}>
        <LpRoot theme={preview.theme} layout="standard">
          {tab === "nav" ? (
            <>
              {navView.items.length >= 2 ? (
                <div className="relative h-24 overflow-hidden">
                  <LpHeader
                    header={preview.header}
                    view={preview.view}
                    links={[]}
                    motion="none"
                    pages={{ items: navView.items.map((i) => ({ ...i, href: "#" })), fit }}
                    editing={{ selected: true, onEdit: () => {}, onJump: () => {}, onNavClick: () => {} }}
                  />
                </div>
              ) : (
                <p className="px-4 py-8 text-center text-[13px] text-(--lp-muted)">ホームのほかに、ページがもう 1 つあると、メニューが出ます。</p>
              )}
            </>
          ) : footer ? (
            <LpSiteFooter content={footer} />
          ) : (
            <p className="px-4 py-8 text-center text-[13px] text-(--lp-muted)">出すものがないので、フッターは出ません。</p>
          )}
        </LpRoot>
      </div>
      <p className="text-[12px] text-soft">
        {tab === "nav" ? (fit === "menu" ? "名前が長い・数が多いため、パソコンの広い画面でも、メニューのボタンにまとめます。" : "広い画面では横に並び、狭い画面ではメニューのボタンにまとまります。") : "ホームの配色で表示しています。"}
        「未公開」のページは、公開するまでお客様には出ません。
      </p>
    </section>
  );
}
