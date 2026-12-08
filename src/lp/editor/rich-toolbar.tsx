"use client";

// 太字・リンクの道具(デザイン仕様 3.6.3)。選んだ文字の上(タッチは下)に「B」「リンク」を出し、リンクはポップオーバーで行き先を決める。
// 文字そのものの書き換えは editable-text.tsx の richFields(欄の手)を借りる: 保存値に記号(** と [文字](行き先))を足す・外すだけ。
// 位置は Canvas の枠(relative)の中の absolute。position: fixed は使わない。道具を押しても、欄のフォーカスと選択範囲は動かさない(mousedown を止める)
//   - 範囲を 1 文字以上選んだとき: B(太字)・リンク。⌘/Ctrl + B・K でも
//   - 範囲なしでリンクの中にカーソルがあるとき: 「行き先・開く・編集・外す」の札
//   - ポップオーバー(role="dialog"): 種類(このサイトのページ・URL・電話・メール)・入力・できあがるリンク・反映・外す・やめる

import { useCallback, useEffect, useRef, useState } from "react";
import { formatOf, linkAt, removeLink, safeHref, setLink, toggleBold } from "@/lp/core/rich";
import { RICH_LINK_EVENT, RICH_UI_ATTR, type RichHandle, richFields } from "./editable-text";

/** リンク先に選べるページ(公開中・下書きの両方) */
export type LinkPage = { title: string; slug: string; isHome: boolean; published: boolean };

type Rect = { x: number; y: number; w: number; h: number };
type Kind = "page" | "url" | "tel" | "mail";
const KINDS: { id: Kind; label: string }[] = [
  { id: "page", label: "このサイトのページ" },
  { id: "url", label: "URL" },
  { id: "tel", label: "電話" },
  { id: "mail", label: "メール" },
];

type Tool = { handle: RichHandle; start: number; end: number; rect: Rect; bold: boolean; link: string | null; room: number | null };
type Chip = { handle: RichHandle; link: { href: string; start: number; end: number; text: string }; rect: Rect };
type Pop = { handle: RichHandle; start: number; end: number; rect: Rect; existing: string | null; kind: Kind; input: string; error: string | null };

const pageHref = (p: Pick<LinkPage, "slug" | "isHome">) => (p.isHome ? "/" : `/${p.slug}`);

/** 行き先から、種類と入力欄の初期値を決める */
function kindOf(href: string, pages: readonly LinkPage[]): { kind: Kind; input: string } {
  if (/^tel:/i.test(href)) return { kind: "tel", input: href.slice(4) };
  if (/^mailto:/i.test(href)) return { kind: "mail", input: href.slice(7) };
  if (pages.some((p) => pageHref(p) === href)) return { kind: "page", input: href };
  return { kind: "url", input: href };
}

/** 種類と入力から、行き先を作る。作れないとき(使えない形)は、理由 */
export function buildHref(kind: Kind, raw: string): { href: string } | { error: string } {
  const v = raw.trim();
  if (!v) return { error: kind === "page" ? "ページを選んでください" : "行き先を入れてください" };
  if (kind === "page") return safeHref(v) ? { href: v } : { error: "この形のリンクは使えません" };
  if (kind === "tel") {
    const digits = v.replace(/[\s()（）]/g, "").replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0)).replace(/[ー－―]/g, "-");
    const href = `tel:${digits}`;
    return safeHref(href) ? { href } : { error: "電話番号は、数字と「+」「-」で入れてください" };
  }
  if (kind === "mail") {
    const href = `mailto:${v}`;
    return safeHref(href) ? { href } : { error: "メールアドレスの形が正しくありません" };
  }
  // URL: 「/」「#」で始まるこのサイトの中の道はそのまま。https:// が無いもの(example.com)は足す。http・https 以外の形は使えない
  if (/^[a-z][a-z0-9+.-]*:/i.test(v) && !/^https?:\/\//i.test(v)) return { error: "この形のリンクは使えません" };
  const href = /^https?:\/\//i.test(v) || v.startsWith("/") || v.startsWith("#") ? v : `https://${v}`;
  return safeHref(href) ? { href } : { error: "この形のリンクは使えません" };
}

const toRect = (r: DOMRect, w: DOMRect): Rect => ({ x: r.left - w.left, y: r.top - w.top, w: r.width, h: r.height });

export function RichToolbar({ wrapper, pages, notice }: { wrapper: HTMLElement | null; pages: readonly LinkPage[]; notice: (msg: string) => void }) {
  const [tool, setTool] = useState<Tool | null>(null);
  const [chip, setChip] = useState<Chip | null>(null);
  const [pop, setPop] = useState<Pop | null>(null);
  const popRef = useRef<Pop | null>(null);
  const [touch, setTouch] = useState(false);
  const raf = useRef(0);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    popRef.current = pop;
  }, [pop]);

  // タッチ(pointer: coarse)か画面が狭いとき: 道具は 44px で、選んだ文字の下に出す
  useEffect(() => {
    const mq = [window.matchMedia("(pointer: coarse)"), window.matchMedia("(max-width: 767px)")];
    const set = () => setTouch(mq.some((m) => m.matches));
    set();
    for (const m of mq) m.addEventListener("change", set);
    return () => {
      for (const m of mq) m.removeEventListener("change", set);
    };
  }, []);

  const measure = useCallback(() => {
    if (popRef.current || !wrapper) return;
    const el = document.activeElement as HTMLElement | null;
    const handle = el ? richFields.get(el) : undefined;
    const sel = window.getSelection();
    const s = handle?.selection();
    if (!handle || !s || !sel || !sel.rangeCount) {
      setTool(null);
      setChip(null);
      return;
    }
    const wr = wrapper.getBoundingClientRect();
    let r = sel.getRangeAt(0).getBoundingClientRect();
    if (!r.width && !r.height) r = (sel.getRangeAt(0).getClientRects()[0] ?? handle.el.getBoundingClientRect()) as DOMRect;
    const rect = toRect(r, wr);
    const text = handle.text();
    if (s.start !== s.end) {
      const f = formatOf(text, s.start, s.end);
      const max = handle.max();
      setTool({ handle, start: s.start, end: s.end, rect, bold: f.bold, link: f.link, room: max === null ? null : Math.max(0, max - text.length) });
      setChip(null);
    } else {
      const l = linkAt(text, s.start, s.start);
      setChip(l ? { handle, link: l, rect } : null);
      setTool(null);
    }
  }, [wrapper]);

  // 選択範囲・フォーカスが変わるたびに、位置を測り直す(1 描画に 1 回)
  useEffect(() => {
    const schedule = () => {
      cancelAnimationFrame(raf.current);
      raf.current = requestAnimationFrame(measure);
    };
    document.addEventListener("selectionchange", schedule);
    document.addEventListener("focusin", schedule);
    document.addEventListener("focusout", schedule);
    window.addEventListener("resize", schedule);
    return () => {
      cancelAnimationFrame(raf.current);
      document.removeEventListener("selectionchange", schedule);
      document.removeEventListener("focusin", schedule);
      document.removeEventListener("focusout", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, [measure]);

  const close = useCallback((refocus: boolean) => {
    const p = popRef.current;
    if (!p) return;
    setPop(null);
    popRef.current = null;
    if (refocus) p.handle.focusRange(p.start, p.end);
    else p.handle.finalize();
  }, []);

  const openPop = useCallback(
    (handle: RichHandle, range?: { start: number; end: number }) => {
      if (!wrapper) return;
      const s = range ?? handle.selection();
      if (!s) return;
      const text = handle.text();
      // カーソルだけでリンクの中なら、そのリンクを編集する。範囲を選んでいるときは、その範囲(中のリンクは置き換える)
      const l = s.start === s.end ? linkAt(text, s.start, s.start) : formatOf(text, s.start, s.end).link ? linkAt(text, s.start, s.end) : null;
      if (s.start === s.end && !l) {
        notice("リンクにする文字を選んでください");
        return;
      }
      const sel = window.getSelection();
      const wr = wrapper.getBoundingClientRect();
      let r = sel && sel.rangeCount ? sel.getRangeAt(0).getBoundingClientRect() : handle.el.getBoundingClientRect();
      if (!r.width && !r.height) r = handle.el.getBoundingClientRect();
      const init = l ? kindOf(l.href, pages) : { kind: "page" as Kind, input: pages[0] ? pageHref(pages[0]) : "" };
      const start = l && s.start === s.end ? l.start : s.start;
      const end = l && s.start === s.end ? l.end : s.end;
      const next: Pop = { handle, start, end, rect: toRect(r, wr), existing: l?.href ?? null, kind: l ? init.kind : pages.length ? "page" : "url", input: l ? init.input : pages.length ? pageHref(pages[0]) : "", error: null };
      popRef.current = next;
      setPop(next);
      setTool(null);
      setChip(null);
    },
    [wrapper, pages, notice],
  );

  // ⌘/Ctrl + K(欄から)
  useEffect(() => {
    const h = (e: Event) => {
      const handle = richFields.get(e.target as HTMLElement);
      if (handle) openPop(handle);
    };
    document.addEventListener(RICH_LINK_EVENT, h);
    return () => document.removeEventListener(RICH_LINK_EVENT, h);
  }, [openPop]);

  // ポップオーバーの外を押したら閉じる(欄へはフォーカスを戻さない。押した先に任せる)
  useEffect(() => {
    if (!pop) return;
    const h = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) close(false);
    };
    document.addEventListener("pointerdown", h, true);
    return () => document.removeEventListener("pointerdown", h, true);
  }, [pop, close]);

  // ポップオーバーを開いたら、入力(ページは選ぶリスト)へフォーカス。外へ移っても、欄は記号の形のまま残る(RICH_UI_ATTR)
  const open = pop !== null;
  useEffect(() => {
    if (!open) return;
    root.current?.querySelector<HTMLElement>('[role="dialog"] input:not([type="radio"]), [role="dialog"] select')?.focus({ preventScroll: true });
    // 狭い画面では、下の編集パネルが画面の下半分を占めて、キャンバスの見える範囲が狭い。ポップオーバー全体(反映・やめるのボタンまで)が見えるよう、キャンバスの中で動かす
    root.current?.querySelector<HTMLElement>('[role="dialog"]')?.scrollIntoView({ block: "nearest" });
  }, [open]);

  if (!wrapper) return null;
  const ww = wrapper.clientWidth;
  const keep = { onMouseDown: (e: React.MouseEvent) => e.preventDefault() };
  const btn = touch ? 44 : 36;

  /** 道具を、選んだ範囲の上(タッチは下)に置く。端ではみ出さないように寄せる */
  const place = (rect: Rect, w: number, h: number, below: boolean) => {
    const gap = 8;
    const x = Math.min(Math.max(4, rect.x + rect.w / 2 - w / 2), Math.max(4, ww - w - 4));
    const wantAbove = !below && rect.y - h - gap >= 4;
    return { left: x, top: wantAbove ? rect.y - h - gap : rect.y + rect.h + gap };
  };

  const doBold = (t: Tool) => {
    const r = t.handle.apply(toggleBold, { start: t.start, end: t.end });
    if (r === "limit") notice("文字数の上限のため、太字の記号を足せません");
  };
  const apply = (p: Pop, fn: Parameters<RichHandle["apply"]>[0]) => {
    const r = p.handle.apply(fn, { start: p.start, end: p.end });
    if (r === "limit") {
      setPop({ ...p, error: "文字数の上限のため、リンクの記号を足せません。文章を少し短くしてください" });
      return;
    }
    // 反映したあと、欄にフォーカスを戻す(選択範囲は apply が戻している)
    setPop(null);
    popRef.current = null;
  };

  const toolW = btn * 2 + 12;
  return (
    <div ref={root} className="pointer-events-none absolute inset-0 z-50 font-sans" {...{ [RICH_UI_ATTR]: "" }}>
      {tool && !pop && (
        <div
          role="toolbar"
          aria-label="文字の装飾"
          className="pointer-events-auto absolute flex flex-col items-center rounded-[10px] bg-white p-1 text-[#16181d] shadow-[0_4px_16px_rgba(0,0,0,0.18)]"
          style={place(tool.rect, toolW, btn + 8 + (tool.room !== null ? 18 : 0), touch)}
          {...keep}
        >
          <div className="flex gap-1">
            <button
              type="button"
              aria-pressed={tool.bold}
              aria-label="太字"
              title="太字（⌘B）"
              className={`inline-flex items-center justify-center rounded-md text-[15px] font-bold hover:bg-[#eceef1] aria-pressed:bg-[#dfe3ff] ${touch ? "size-11" : "size-9"}`}
              onClick={() => doBold(tool)}
            >
              B
            </button>
            <button
              type="button"
              aria-pressed={tool.link !== null}
              aria-label="リンク"
              title="リンク（⌘K）"
              className={`inline-flex items-center justify-center rounded-md text-[13px] hover:bg-[#eceef1] aria-pressed:bg-[#dfe3ff] ${touch ? "h-11 min-w-11 px-2" : "h-9 min-w-9 px-2"}`}
              onClick={() => openPop(tool.handle, { start: tool.start, end: tool.end })}
            >
              リンク
            </button>
          </div>
          {tool.room !== null && <p className="px-1 pt-0.5 text-[11px] whitespace-nowrap text-[#5b6068]">残り {tool.room} 字（記号を含みます）</p>}
        </div>
      )}
      {chip && !pop && !tool && <LinkChip chip={chip} touch={touch} at={place(chip.rect, 300, touch ? 44 : 36, true)} keep={keep} onEdit={() => openPop(chip.handle, { start: chip.link.start, end: chip.link.start })} onRemove={() => chip.handle.apply(removeLink)} />}
      {pop && (
        <div
          role="dialog"
          aria-label="リンクを付ける"
          className="pointer-events-auto absolute flex flex-col gap-3 rounded-xl bg-white p-3 text-[#16181d] shadow-[0_8px_28px_rgba(0,0,0,0.22)]"
          style={{ ...place(pop.rect, touch ? Math.max(200, ww - 16) : 340, 260, true), width: touch ? Math.max(200, ww - 16) : 340 }}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.stopPropagation();
              close(true);
            }
          }}
        >
          <PopBody
            pop={pop}
            pages={pages}
            touch={touch}
            onChange={(patch) => setPop({ ...pop, ...patch, error: null })}
            onSubmit={() => {
              const r = buildHref(pop.kind, pop.input);
              if ("error" in r) setPop({ ...pop, error: r.error });
              else apply(pop, (v, s, e) => setLink(v, s, e, r.href));
            }}
            onRemove={() => apply(pop, removeLink)}
            onCancel={() => close(true)}
          />
        </div>
      )}
    </div>
  );
}

function LinkChip({ chip, touch, at, keep, onEdit, onRemove }: { chip: Chip; touch: boolean; at: { left: number; top: number }; keep: { onMouseDown: (e: React.MouseEvent) => void }; onEdit: () => void; onRemove: () => void }) {
  const href = chip.link.href;
  const short = href.length > 28 ? `${href.slice(0, 27)}…` : href;
  const h = touch ? "h-11" : "h-9";
  return (
    <div role="group" aria-label="リンク" className={`pointer-events-auto absolute flex items-center gap-1 rounded-[10px] bg-white px-2 text-[12px] text-[#16181d] shadow-[0_4px_16px_rgba(0,0,0,0.18)] ${h}`} style={at} {...keep}>
      <span className="max-w-[180px] truncate text-[#5b6068]" title={href}>
        {short}
      </span>
      <button type="button" className={`rounded-md px-2 hover:bg-[#eceef1] ${h}`} onClick={() => window.open(href, "_blank", "noopener,noreferrer")}>
        開く ↗
      </button>
      <button type="button" className={`rounded-md px-2 hover:bg-[#eceef1] ${h}`} onClick={onEdit}>
        編集
      </button>
      <button type="button" className={`rounded-md px-2 hover:bg-[#eceef1] ${h}`} onClick={onRemove}>
        外す
      </button>
    </div>
  );
}

function PopBody({
  pop,
  pages,
  touch,
  onChange,
  onSubmit,
  onRemove,
  onCancel,
}: {
  pop: Pop;
  pages: readonly LinkPage[];
  touch: boolean;
  onChange: (patch: Partial<Pop>) => void;
  onSubmit: () => void;
  onRemove: () => void;
  onCancel: () => void;
}) {
  const built = buildHref(pop.kind, pop.input);
  const h = touch ? "min-h-11" : "min-h-9";
  const fieldCls = `field ${h} w-full`;
  return (
    <>
      <div role="radiogroup" aria-label="リンクの種類" className="grid grid-cols-4 gap-1 text-[12px]">
        {KINDS.map((k) => (
          <label key={k.id} className={`flex cursor-pointer items-center justify-center rounded-md border border-[#d7dae0] px-1 text-center leading-tight has-checked:border-[#2f4bd8] has-checked:bg-[#eef0ff] has-focus-visible:outline-2 has-focus-visible:outline-[#2f4bd8] ${touch ? "min-h-11" : "min-h-9"}`}>
            <input
              type="radio"
              name="lp-rich-kind"
              className="sr-only"
              checked={pop.kind === k.id}
              onChange={() => onChange({ kind: k.id, input: k.id === "page" ? (pages[0] ? pageHref(pages[0]) : "") : "" })}
            />
            {k.label}
          </label>
        ))}
      </div>
      {pop.kind === "page" ? (
        pages.length ? (
          <select aria-label="ページ" className={fieldCls} value={pop.input} onChange={(e) => onChange({ input: e.target.value })}>
            {pages.map((p) => (
              <option key={p.slug + String(p.isHome)} value={pageHref(p)}>
                {p.title || "(名前なし)"}（{pageHref(p)}）{p.published ? "" : " 未公開"}
              </option>
            ))}
          </select>
        ) : (
          <p className="text-[12px] text-[#5b6068]">リンクできるページがありません</p>
        )
      ) : (
        <input
          className={fieldCls}
          aria-label={pop.kind === "url" ? "URL" : pop.kind === "tel" ? "電話番号" : "メールアドレス"}
          type={pop.kind === "url" ? "url" : pop.kind === "tel" ? "tel" : "email"}
          inputMode={pop.kind === "tel" ? "tel" : undefined}
          autoComplete="off"
          placeholder={pop.kind === "url" ? "https://example.com" : pop.kind === "tel" ? "03-1234-5678" : "info@example.com"}
          value={pop.input}
          onChange={(e) => onChange({ input: e.target.value })}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.nativeEvent.isComposing) {
              e.preventDefault();
              onSubmit();
            }
          }}
        />
      )}
      <p className="min-h-4 text-[12px] break-all text-[#5b6068]" aria-live="polite">
        {pop.error ? <span className="text-[#dc2626]">{pop.error}</span> : "href" in built ? `できあがるリンク: ${built.href}` : ""}
      </p>
      <div className="flex flex-wrap items-center justify-end gap-2">
        {pop.existing && (
          <button type="button" className={`btn-secondary mr-auto ${h}`} onClick={onRemove}>
            リンクを外す
          </button>
        )}
        <button type="button" className={`btn-secondary ${h}`} onClick={onCancel}>
          やめる
        </button>
        <button type="button" className={`btn-primary ${h}`} onClick={onSubmit}>
          反映
        </button>
      </div>
    </>
  );
}
