"use client";

// ヘッダー(スクロールすると上に出る帯)の設定。左のページのヘッダーを押すか、ページ全体の「ページの構成」から開く。
// 開いている間は、左のページのヘッダーをいつも出す(見ながら直せるように)
import {
  headerHoursText,
  LP_HEADER_LINK_LABELS,
  LP_HEADER_LINK_MAX,
  LP_HEADER_SHOW_IDS,
  LP_HEADER_SHOWS,
  LP_HEADER_STYLE_IDS,
  LP_HEADER_STYLES,
  LP_HEADER_TONE_IDS,
  LP_HEADER_TONES,
  LP_MOTIONS,
  LP_SECTIONS,
  type LpData,
  type LpDoc,
  type LpHeader,
  type LpMotionId,
  type LpPalette,
  type LpSiteHeader,
} from "@/lp/core/doc";
import { setHeader, setHeaderLinkLabel, toggleHeaderLink } from "@/lp/core/edit";
import { phoneDigits } from "@/lp/core/phone";
import { ButtonField, ImageField, Toggle } from "./fields";
import { headerFor, isMultiPage, type LpSiteView } from "@/lp/core/site";
import { resolveTheme } from "@/lp/core/style";
import type { ReactNode } from "react";
import type { EditorOps } from "./sidebar";

const card = (active: boolean) => `rounded-lg border px-3 py-2.5 text-left transition-colors ${active ? "border-primary bg-accent-soft ring-1 ring-primary" : "border-border hover:bg-hover"}`;

/** 動きの説明(ページ全体の「動き」に合わせる) */
const MOTION_NOTE = {
  none: "すぐに出て、すぐに隠れます。",
  subtle: "上からゆっくり滑り降り、着地したあとに影が付きます。中身は店名 → リンク → ボタンの順に少しずつ遅れて出ます。隠れるときは短く上へ抜けます。",
  lively: "上から少しはずむように降りてきます。中身は店名 → リンク → ボタンの順に少しずつ遅れて出ます。隠れるときは短く上へ抜けます。",
} as const;

/**
 * ヘッダーの見た目の設定(出す・出さない、いつ出すか、形、色、左・右に出すもの)。編集画面のヘッダーのパネル(1 ページのサイト)と、
 * サイト共通のヘッダーの設定の画面(/admin/lp/site/header。保存先は lp-site)の、どちらも同じ部品を使う。
 * linksSlot = 「左に出すもの」の次に出すもの(ページ内のリンク。ページごとの設定なので、共通の設定の画面には出さない)
 */
export function HeaderControls({
  h,
  set,
  palette,
  motion,
  pagesMode,
  data,
  pageId,
  linksSlot,
}: {
  h: LpSiteHeader;
  set: (patch: Partial<LpSiteHeader>, key?: string | null) => void;
  palette: Omit<LpPalette, "label">;
  motion: LpMotionId;
  pagesMode: boolean;
  data: LpData;
  /** ロゴの画像を置くページ(画像はそのページの持ち物として保存される) */
  pageId: number;
  linksSlot?: ReactNode;
}) {
  const hasPhone = phoneDigits(data.shop.phone) !== "";
  return (
    <>
      <Toggle label="スクロールしたときに、上にヘッダーを出す" checked={h.enabled} onChange={(v) => set({ enabled: v })} hint="店名・ページ内のリンク・予約のボタンなどを、画面の上にまとめて出します。" />

      {h.enabled && (
        <>
          <section className="space-y-2">
            <h3 className="section-title">いつ出すか</h3>
            <div className="grid gap-1.5">
              {LP_HEADER_SHOW_IDS.map((id) => {
                // ページ間のナビは、最初の画面から出しておく(開いた直後にナビが無いと、ほかのページへ行けないため)
                const off = pagesMode && id === "hero";
                return (
                  <button key={id} type="button" aria-pressed={h.show === id} disabled={off} className={`${card(h.show === id)} disabled:cursor-not-allowed disabled:opacity-50`} onClick={() => set({ show: id })}>
                    <span className="block text-[13px] font-medium">{LP_HEADER_SHOWS[id].label}</span>
                    <span className="mt-0.5 block text-[12px] leading-relaxed text-soft">{off ? "ナビがあるサイトでは選べません（ナビを、最初の画面から出すため。いまは「いつも」と同じ動きです）" : LP_HEADER_SHOWS[id].hint}</span>
                  </button>
                );
              })}
            </div>
            {pagesMode && h.show === "up" && <p className="text-[12px] leading-relaxed text-soft">ページを開いた直後は、ナビが隠れています。少し下へ読み進めて、上へ戻ると出ます。</p>}
          </section>

          <section className="space-y-2">
            <h3 className="section-title">形</h3>
            <div className="grid grid-cols-2 gap-1.5">
              {LP_HEADER_STYLE_IDS.map((id) => (
                <button key={id} type="button" aria-pressed={h.style === id} className={card(h.style === id)} onClick={() => set({ style: id })}>
                  {/* 見本: 帯 = 幅いっぱい / カプセル = 浮かぶ角丸 */}
                  <span className="relative block h-10 overflow-hidden rounded-md bg-muted" aria-hidden>
                    <span
                      className={`absolute flex items-center justify-between px-1.5 ${id === "bar" ? "inset-x-0 top-0 h-3.5" : "inset-x-2 top-1.5 h-3.5 rounded-full shadow-[0_2px_5px_rgb(0_0_0/0.25)]"}`}
                      style={{ background: palette.bg }}
                    >
                      <span className="h-1 w-5 rounded-full" style={{ background: palette.fg, opacity: 0.6 }} />
                      <span className="h-2 w-4 rounded-full" style={{ background: palette.accent }} />
                    </span>
                  </span>
                  <span className="mt-2 block text-[13px]">{LP_HEADER_STYLES[id].label}</span>
                </button>
              ))}
            </div>
          </section>

          <section className="space-y-2">
            <h3 className="section-title">色</h3>
            <div className="grid grid-cols-3 gap-1.5">
              {LP_HEADER_TONE_IDS.map((id) => (
                <button key={id} type="button" aria-pressed={h.tone === id} title={LP_HEADER_TONES[id].hint} className={card(h.tone === id)} onClick={() => set({ tone: id })}>
                  <span
                    className="block h-6 rounded-md border border-black/10"
                    style={{
                      background:
                        id === "accent" ? palette.accent : id === "base" ? palette.bg : `linear-gradient(135deg, ${palette.bg}cc, ${palette.surface}aa), repeating-linear-gradient(45deg, ${palette.line} 0 4px, transparent 4px 8px)`,
                    }}
                    aria-hidden
                  />
                  <span className="mt-1.5 block text-[12px]">{LP_HEADER_TONES[id].label}</span>
                </button>
              ))}
            </div>
          </section>

          <section className="space-y-3">
            <h3 className="section-title">左に出すもの</h3>
            <div className="grid grid-cols-2 gap-1.5">
              {(["name", "logo"] as const).map((id) => (
                <button key={id} type="button" aria-pressed={h.brand === id} className={card(h.brand === id)} onClick={() => set({ brand: id })}>
                  <span className="block text-[13px]">{id === "name" ? "店名" : "ロゴの画像"}</span>
                  <span className="mt-0.5 block truncate text-[12px] text-soft">{id === "name" ? data.shop.name || "（設定 → 店舗情報で入力）" : h.logo ? "画像あり" : "画像を選んでください"}</span>
                </button>
              ))}
            </div>
            {h.brand === "logo" && (
              <ImageField compact pageId={pageId} value={h.logo} onChange={(url) => set({ logo: url })} hint="横長の画像がおすすめです（高さ 30px で表示）。画像が無いときは店名を出します。" />
            )}
          </section>

          {linksSlot}

          <section className="space-y-3">
            <h3 className="section-title">右に出すもの</h3>
            <Toggle label="予約などのボタン" checked={h.showButton} onChange={(v) => set({ showButton: v })} />
            {h.showButton && <ButtonField value={h.button} data={data} onChange={(k, v) => set({ button: { ...h.button, [k]: v } }, k === "kind" ? null : `header:button.${k}`)} />}
            <Toggle
              label="電話をかけるボタン"
              checked={h.phone && hasPhone}
              onChange={(v) => set({ phone: v })}
              hint={hasPhone ? `PC の広い画面では番号も出します（${data.shop.phone}）` : "お店の電話番号が未設定のため出せません（設定 → 店舗情報）"}
            />
            <Toggle
              label="Instagram のボタン"
              checked={h.instagram && !!data.instagram}
              onChange={(v) => set({ instagram: v })}
              hint={data.instagram ? `@${data.instagram.username}` : "お店の Instagram が未設定のため出せません（設定 → Instagram 連携）"}
            />
            <Toggle label="営業時間" checked={h.hours} onChange={(v) => set({ hours: v })} hint={`PC の広い画面で出します（${headerHoursText(data.shop)}）`} />
            <Toggle label="読み進みのバー" checked={h.progress} onChange={(v) => set({ progress: v })} hint="ヘッダーの下の端に、ページをどこまで読んだかを細い線で出します" />
          </section>

          <section className="space-y-1.5">
            <h3 className="section-title">動き</h3>
            <p className="text-[12px] leading-relaxed text-soft">
              ページ全体の「動き」（いま: {LP_MOTIONS[motion].label}）に合わせます。{MOTION_NOTE[motion]}
              「視差効果を減らす」設定の端末では、短いフェードだけにします。
            </p>
          </section>
        </>
      )}
    </>
  );
}

/** ページ内のリンク(ページごとの設定。ナビが「ページの中のリンク」のときと、1 ページのサイトで使う) */
function HeaderLinks({ doc, ops }: { doc: LpDoc; ops: EditorOps }) {
  const h = doc.header;
  const linked = new Set(h.links.map((l) => l.sectionId));
  const full = h.links.length >= LP_HEADER_LINK_MAX;
  return (
<section className="space-y-2">
          <div className="flex items-baseline justify-between">
            <h3 className="section-title">ページ内のリンク</h3>
            <span className="text-[12px] text-soft tabular-nums">
              {h.links.length} / {LP_HEADER_LINK_MAX}
            </span>
          </div>
          <p className="text-[12px] leading-relaxed text-soft">押すと、そのセクションまでスクロールします。いま見ているセクションのリンクには下線が付きます。スマホではメニューのボタンにまとめます。</p>
          <ul className="space-y-1" data-header-links>
            {doc.sections.map((s) => {
              const on = linked.has(s.id);
              const label = h.links.find((l) => l.sectionId === s.id)?.label ?? "";
              return (
                <li key={s.id} className={`rounded-lg border px-2.5 py-2 ${on ? "border-primary/40 bg-accent-soft/50" : "border-border"}`}>
                  <label className="flex items-center gap-2 text-[13px]">
                    <input
                      type="checkbox"
                      className="size-4 accent-[var(--accent)]"
                      checked={on}
                      disabled={(!on && full) || s.hidden}
                      onChange={(e) => ops.apply((d) => toggleHeaderLink(d, s.id, e.target.checked))}
                    />
                    <span className={`flex-1 truncate ${s.hidden ? "text-subtle line-through" : ""}`}>{LP_SECTIONS[s.type].label}</span>
                    {s.hidden && <span className="text-[11px] text-subtle">非表示</span>}
                  </label>
                  {on && (
                    <input
                      className="field mt-1.5 h-8 text-[13px]"
                      value={label}
                      maxLength={16}
                      placeholder={LP_HEADER_LINK_LABELS[s.type]}
                      aria-label={`${LP_SECTIONS[s.type].label}のリンクの名前`}
                      onChange={(e) => ops.apply((d) => setHeaderLinkLabel(d, s.id, e.target.value), `header:link:${s.id}`)}
                    />
                  )}
                </li>
              );
            })}
          </ul>
          {full && <p className="text-[12px] text-soft">リンクは {LP_HEADER_LINK_MAX} つまでです。</p>}
        </section>
  );
}

/** 「いつ出すか」などの、いまの共通の設定の要約(編集画面では直せない。サイト共通の設定の画面で直す) */
function sharedSummary(h: LpSiteHeader): string {
  if (!h.enabled) return "ヘッダーは出さない設定です";
  return [`いつ出すか: ${LP_HEADER_SHOWS[h.show].label}`, `形: ${LP_HEADER_STYLES[h.style].label}`, `色: ${LP_HEADER_TONES[h.tone].label}`].join(" / ");
}

export function HeaderPanel({ doc, data, ops, pageId, site }: { doc: LpDoc; data: LpData; ops: EditorOps; pageId: number; site: LpSiteView }) {
  const pagesMode = site.nav.mode === "pages";
  // 共通設定を使うサイト(公開ページが 2 つ以上)のときは、ヘッダーの見た目は全ページ共通(lp-site)。ここでは直さず、設定の画面へ案内する
  const multi = isMultiPage(site);
  const h = headerFor(doc, site);
  const set = (patch: Partial<LpSiteHeader>, key: string | null = null) => ops.apply((d) => setHeader(d, patch as Partial<LpHeader>), key);

  if (multi) {
    return (
      <div className="space-y-6 p-4" data-header-panel data-header-shared>
        <section className="space-y-2" data-header-shared-note>
          <h3 className="section-title">ヘッダーの見た目はサイト共通です</h3>
          <p className="text-[12px] leading-relaxed text-soft">
            公開しているページが 2 つ以上あるので、ヘッダーを出すか・いつ出すか・形・色・ボタンなどは、全ページで同じ設定を使います。ここでは変えられません（配色・書体は、ページごとのままです）。
          </p>
          <p className="rounded-lg border border-border px-3 py-2 text-[12px] text-soft" data-header-shared-summary>
            いまの設定: {sharedSummary(h)}
          </p>
          <button type="button" className="btn-secondary h-11! w-full" onClick={() => ops.openSite("header")}>
            ヘッダーの設定を開く（全ページ共通）
          </button>
        </section>

        {pagesMode && (
<section className="space-y-2" data-header-nav>
            <h3 className="section-title">ナビ（全ページ共通）</h3>
            <ol className="flex flex-wrap gap-1.5" aria-label="ナビに出ているページ">
              {site.nav.items.map((it) => (
                <li key={it.id} className={`rounded-full border px-3 py-1 text-[12px] ${it.current ? "border-primary bg-accent-soft font-medium" : "border-border"}`}>
                  {it.label}
                  {it.draft && <span className="ml-1 text-subtle">（未公開）</span>}
                </li>
              ))}
            </ol>
            <p className="text-[12px] leading-relaxed text-soft">公開しているページが 2 つ以上あるので、ページ内のリンクの代わりに、ページどうしのリンクを出しています。名前・並び・出すページは、全ページで同じです。</p>
            <button type="button" className="btn-secondary h-11! w-full" onClick={() => ops.openSite("nav")}>
              ナビ・フッターの設定を開く
            </button>
          </section>
        )}

        {!pagesMode && h.enabled && <HeaderLinks doc={doc} ops={ops} />}
      </div>
    );
  }

  return (
    <div className="space-y-6 p-4" data-header-panel>
      {pagesMode && (
        <p className="rounded-lg border border-border px-3 py-2 text-[12px] leading-relaxed text-soft" data-header-pages-note>
          いま公開しているページは 1 つです。ナビに未公開のページが入っているので、編集画面とプレビューのヘッダーには、ページどうしのリンクも出ています。お客様のページは、公開しているページが 2 つになるまで、ここで設定する「ページ内のリンク」のままです。2 つになると、ヘッダーの見た目は全ページ共通の設定に切り替わります。
        </p>
      )}
      <HeaderControls h={h} set={set} palette={resolveTheme(doc.theme).colors} motion={doc.theme.motion} pagesMode={false} data={data} pageId={pageId} linksSlot={<HeaderLinks doc={doc} ops={ops} />} />
    </div>
  );
}
