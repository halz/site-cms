"use client";

import { useActionState, useEffect, useId, useRef, useState } from "react";
import { FormError, SubmitButton, Tag } from "@/lp/host/ui";
import { headerView, type LpData, type LpDoc } from "@/lp/core/doc";
import { resolveTheme } from "@/lp/core/style";
import {
  hasShopHours,
  hoursText,
  isSharedSite,
  LP_FOOTER_NOTE_MAX,
  LP_NAV_LABEL_MAX,
  LP_NAV_MAX,
  type LpNavPage,
  type LpSite,
  type LpSiteHeader,
  navFit,
  pageRef,
  parsePageRef,
  resolveFooter,
  resolveNav,
  sharedHeaderOf,
  shortTitle,
} from "@/lp/core/site";
import { HeaderControls } from "@/lp/editor/header-panel";
import { LpHeader } from "@/lp/ui/lp-header";
import { LpSiteFooter } from "@/lp/ui/lp-footer";
import { LpRoot } from "@/lp/ui/lp-view";
import { type LpSiteFormState, saveLpSiteAction } from "./actions";

export type SitePreview = {
  /** 見た目の確認に使う、ホームのページの配色・書体 */
  theme: LpDoc["theme"];
  homeId: number;
  data: LpData;
};

const BTN = "btn-secondary h-11! min-w-11 px-3! text-[13px]!";

/** 文字数(見た目の 1 文字) */
const count = (s: string) => Array.from(s).length;

export function SiteForm({
  tab,
  site,
  pages,
  canEdit,
  preview,
  homeHeader,
}: {
  tab: "nav" | "header" | "footer";
  site: LpSite;
  pages: LpNavPage[];
  canEdit: boolean;
  preview: SitePreview | null;
  /** ホームの公開中のヘッダーの設定(共通の設定がまだ無いときの出発点) */
  homeHeader: LpSiteHeader | null;
}) {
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
  // 共通のヘッダーの設定(まだ無いときは、ホームのヘッダーの設定から始める。直して保存すると、共通の設定になる)
  const head = sharedHeaderOf(draft, homeHeader);
  const setHead = (patch: Partial<LpSiteHeader>) => setDraft((d) => ({ ...d, header: { ...sharedHeaderOf(d, homeHeader), ...patch } }));

  return (
    <form action={action} className="space-y-5" data-lp-site-form>
      <input type="hidden" name="base" value={JSON.stringify(base)} />
      <input type="hidden" name="next" value={JSON.stringify(draft)} />
      <fieldset disabled={!canEdit} className="space-y-5">
        {tab === "nav" ? (
          <NavTab draft={draft} pages={pages} onChange={nav} />
        ) : tab === "header" ? (
          <HeaderTab draft={draft} head={head} setHead={setHead} pages={pages} preview={preview} />
        ) : (
          <FooterTab draft={draft} onChange={foot} data={preview?.data ?? null} />
        )}
        <Preview tab={tab} draft={draft} pages={pages} preview={preview} head={head} />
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
        <p className="text-[12px] text-subtle">ナビ・ヘッダー・フッターの変更は、LP を公開できる人だけができます（設定 → 権限）。</p>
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
  // 押したボタンの行が消える・動くと、フォーカスが本文の先頭(body)に落ちる。一覧が変わったあとに、次のフォーカス先(先に見つかったもの)へ移す
  const nextFocus = useRef<string[] | null>(null);
  useEffect(() => {
    const targets = nextFocus.current;
    if (!targets) return;
    nextFocus.current = null;
    for (const sel of targets) {
      const el = document.querySelector<HTMLElement>(sel);
      if (el && !(el instanceof HTMLButtonElement && el.disabled)) {
        el.focus();
        return;
      }
    }
  }, [items]);
  const move = (i: number, d: number) => {
    const next = [...items];
    const j = i + d;
    if (j < 0 || j >= next.length) return;
    // 動かしたあとも、同じ行の同じ向きのボタンに(端に着いて押せなくなったら、反対向きのボタンへ)
    const row = `[data-nav-item="${next[i].to}"]`;
    nextFocus.current = [`${row} [data-move="${d < 0 ? "up" : "down"}"]`, `${row} [data-move="${d < 0 ? "down" : "up"}"]`];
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
                    <button type="button" className={BTN} data-move="up" aria-label={`${p?.title ?? "削除されたページ"}を上へ`} disabled={i === 0} onClick={() => move(i, -1)}>
                      ↑ 上へ
                    </button>
                    <button type="button" className={BTN} data-move="down" aria-label={`${p?.title ?? "削除されたページ"}を下へ`} disabled={i === items.length - 1} onClick={() => move(i, 1)}>
                      ↓ 下へ
                    </button>
                    <button type="button" className={`${BTN} ml-auto`} aria-label={`${p?.title ?? "削除されたページ"}をメニューから外す`}
                      onClick={() => {
                        // 外したページは「メニューに出していないページ」へ移るので、その行の「追加」へ。無ければ(削除されたページ)、次の行の名前の欄・前の行の名前の欄へ
                        const nextRow = items[i + 1] ?? items[i - 1];
                        nextFocus.current = [p ? `[data-nav-rest] button[data-add="${it.to}"]` : "", nextRow ? `[data-nav-item="${nextRow.to}"] input` : "", "[data-nav-items] input"].filter(Boolean);
                        setItems(items.filter((_, j) => j !== i));
                      }}>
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
                    <button
                      type="button"
                      className={BTN}
                      data-add={pageRef(p.id)}
                      disabled={full}
                      aria-label={`${p.title}をメニューに追加`}
                      onClick={() => {
                        // 押した行は一覧から消えるので、足した行の名前の欄へ
                        nextFocus.current = [`[data-nav-item="${pageRef(p.id)}"] input`];
                        setItems([...items, { to: pageRef(p.id), label: "" }]);
                      }}
                    >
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

// ---- ヘッダー(全ページ共通の見た目) ----

function HeaderTab({ draft, head, setHead, pages, preview }: { draft: LpSite; head: LpSiteHeader; setHead: (p: Partial<LpSiteHeader>) => void; pages: LpNavPage[]; preview: SitePreview | null }) {
  const multi = isSharedSite(true, pages);
  const published = pages.filter((p) => p.published).length;
  if (!preview) return <p className="card text-[13px] text-soft">ページを作ると、ここでヘッダーの見た目を決められます。</p>;
  const palette = resolveTheme(preview.theme).colors;
  return (
    <section className="card space-y-4" data-header-tab>
      <div className="space-y-1.5">
        <h2 className="section-title mb-0">ヘッダーの見た目（全ページ共通）</h2>
        <p className="text-[12px] leading-relaxed text-soft">
          公開しているページが 2 つ以上あるとき、ヘッダーを出すか・いつ出すか・形・色・ボタンなどは、全ページでこの設定を使います。配色・書体は、ページごとのままです。ページ内のリンクは、各ページの編集画面で決めます。
        </p>
        {draft.header === null && (
          <p className="banner-warning" data-header-unsaved>
            まだ共通の設定を保存していません。いまは、ホームのページのヘッダーの設定を使っています。変えて保存すると、全ページ共通の設定になります。
          </p>
        )}
        {!multi && <p className="text-[12px] leading-relaxed text-soft">いまは、公開しているページが {published} ページなので、各ページ自身のヘッダーの設定を使っています。公開が 2 ページ以上になると、この設定が全ページに効きます。</p>}
      </div>
      <div className="space-y-6" data-header-controls>
        <HeaderControls h={head} set={(p) => setHead(p)} palette={palette} motion={preview.theme.motion} pagesMode={draft.nav.kind === "pages"} data={preview.data} pageId={preview.homeId} />
      </div>
    </section>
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

function Preview({ tab, draft, pages, preview, head }: { tab: "nav" | "header" | "footer"; draft: LpSite; pages: LpNavPage[]; preview: SitePreview | null; head: LpSiteHeader }) {
  if (!preview) return <p className="text-[12px] text-subtle">ページを作ると、ここに見た目が出ます。</p>;
  // 実際の条件のとおりに見せる(下書きのページも並べる。「未公開」の札つき)
  const real = resolveNav(draft, pages, preview.homeId, { preview: true });
  // 共通設定を使うか(公開ページが 2 つ以上)と、ページどうしのナビを出すか(ナビに 2 項目以上)は別
  const shared = isSharedSite(true, pages);
  const navPages = real.items.length >= 2;
  // ヘッダーの見た目は共通の設定(ページが 2 つ以上のときだけ効く。1 つのうちは、ホームの設定の見え方の目安)
  const header = { show: "always" as const, style: head.style, tone: head.tone, progress: false };
  const view = headerView(head, preview.data);
  const fit = navFit(real.items.map((i) => i.label));
  const anchors = draft.nav.kind === "anchors";
  const footer = resolveFooter(draft.footer, real, { shop: preview.data.shop, instagram: preview.data.instagram, sns: preview.data.sns });
  return (
    <section className="card space-y-2" aria-label="見た目の確認">
      <h2 className="section-title">見た目の確認</h2>
      <div className="overflow-clip rounded-lg border border-border" data-site-preview={tab}>
        <LpRoot theme={preview.theme} layout="standard">
          {tab === "footer" ? (
            footer ? (
              <LpSiteFooter content={footer} />
            ) : (
              <p className="px-4 py-8 text-center text-[13px] text-(--lp-muted)">出すものがないので、フッターは出ません。</p>
            )
          ) : tab === "nav" && anchors ? (
            <p className="px-4 py-8 text-center text-[13px] text-(--lp-muted)">ほかのページへのリンクは出しません。各ページのヘッダーに、そのページの中のリンクが出ます。</p>
          ) : tab === "nav" && !navPages ? (
            <p className="px-4 py-8 text-center text-[13px] text-(--lp-muted)">ホームのほかに、ページがもう 1 つあると、メニューが出ます。</p>
          ) : head.enabled ? (
            <div className="relative h-24 overflow-hidden">
              <LpHeader
                header={header}
                view={view}
                links={[]}
                motion="none"
                pages={!anchors && navPages ? { items: real.items.map((i) => ({ ...i, href: "#" })), fit } : undefined}
                editing={{ selected: true, onEdit: () => {}, onJump: () => {}, onNavClick: () => {} }}
              />
            </div>
          ) : (
            <p className="px-4 py-8 text-center text-[13px] text-(--lp-muted)">ヘッダーは出さない設定です。</p>
          )}
        </LpRoot>
      </div>
      <p className="text-[12px] text-soft">
        {tab === "footer"
          ? shared
            ? "ホームの配色で表示しています。ナビが「ページの中のリンク」のときも、ひとこと・営業時間・SNS は出ます（ページの一覧だけは、ページどうしのリンクのときに出ます）。"
            : "ホームの配色で、ページが 2 つ以上になったときの見た目を表示しています。いまのお客様のページには、これまでのフッター（店名・住所・電話）が出ます。"
          : tab === "header"
            ? "ホームの配色で表示しています。ページが 2 つ以上のとき、全ページがこの見た目になります。"
            : fit === "menu"
              ? "名前が長い・数が多いため、パソコンの広い画面でも、メニューのボタンにまとめます。"
              : "広い画面では横に並び、狭い画面ではメニューのボタンにまとまります。"}
        「未公開」のページは、公開するまでお客様には出ません。
      </p>
    </section>
  );
}
