"use client";

// 太字・リンクの道具(デザイン仕様 3.6.3)。選んだ文字の上(タッチは下)に「B」「リンク」を出し、リンクはポップオーバーで行き先を決める。
// 文字そのものの書き換えは editable-text.tsx の richFields(欄の手)を借りる: 保存値に記号(** と [文字](行き先))を足す・外すだけ。
// 位置は Canvas の枠(relative)の中の absolute。position: fixed は使わない。道具を押しても、欄のフォーカスと選択範囲は動かさない(mousedown を止める)
// 置き場は、実測した大きさで、キャンバスの見えている範囲(スクロールする枠のうち、下の編集パネルに隠れていない部分)の内側に決める(Floating・placeFloating)
//   - 範囲を 1 文字以上選んだとき: B(太字)・リンク。⌘/Ctrl + B・K でも
//   - 範囲なしでリンクの中にカーソルがあるとき: 「行き先・開く・編集・外す」の札
//   - ポップオーバー(role="dialog"): 種類(このサイトのページ・URL・電話・メール)・入力・できあがるリンク・反映・外す・やめる

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { formatOf, linkAt, pageHrefId, removeLink, safeHref, setLink, toggleBold } from "@/lp/core/rich";
import { placeFloating, type Rect as GRect } from "./direct-geometry";
import { LIMIT_MESSAGE, RICH_LINK_EVENT, RICH_UI_ATTR, type RichHandle, richFields } from "./editable-text";

/** リンク先に選べるページ(公開中・下書きの両方)。リンクには ID で入れる(page:<ID>。URL 名を変えてもリンクが切れない) */
export type LinkPage = { id: number; title: string; slug: string; isHome: boolean; published: boolean };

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

/** ページの公開 URL(/ か /<URL 名>)。確認用の表示に使う */
const pagePath = (p: Pick<LinkPage, "slug" | "isHome">) => (p.isHome ? "/" : `/${p.slug}`);
/** ページへのリンクの保存値(ページを選ぶ欄の値) */
const pageValue = (p: Pick<LinkPage, "id">) => `page:${p.id}`;

/** 行き先から、種類と入力欄の初期値を決める。ページへのリンク(page:<ID>)は「このサイトのページ」。手で打った「/」から始まる行き先は URL */
function kindOf(href: string): { kind: Kind; input: string } {
  if (/^tel:/i.test(href)) return { kind: "tel", input: href.slice(4) };
  if (/^mailto:/i.test(href)) return { kind: "mail", input: href.slice(7) };
  if (pageHrefId(href) !== null) return { kind: "page", input: href };
  return { kind: "url", input: href };
}

/** 確認用の 1 行・札に出す行き先: ページへのリンクは / や /<URL 名>(ページが見つからないときはその旨) */
function shownHref(href: string, pages: readonly LinkPage[]): string {
  const id = pageHrefId(href);
  if (id === null) return href;
  const p = pages.find((x) => x.id === id);
  return p ? `${pagePath(p)}${p.published ? "" : "（未公開）"}` : "（見つからないページ）";
}

/** 種類と入力から、行き先を作る。作れないとき(使えない形)は、理由 */
export function buildHref(kind: Kind, raw: string): { href: string } | { error: string } {
  const v = raw.trim();
  if (!v) return { error: kind === "page" ? "ページを選んでください" : "行き先を入れてください" };
  if (kind === "page") return pageHrefId(v) !== null ? { href: v } : { error: "ページを選んでください" };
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

/**
 * いま見えている範囲(wrapper の座標)。左右 = ページの枠とスクロールする枠(キャンバス)の重なり、上下 = スクロールする枠の中身の見えている部分。
 * 下の編集パネル(狭い画面ではキャンバスの下に並ぶ)はスクロールする枠の外なので、含まれない。
 * 画面キーボードが出ているときは、見えている画面(visualViewport)の内側だけ
 */
function visibleIn(wrapper: HTMLElement): GRect {
  const wr = wrapper.getBoundingClientRect();
  const sc = wrapper.closest<HTMLElement>("[data-lp-canvas]");
  const vv = window.visualViewport;
  let left = Math.max(wr.left, vv ? vv.offsetLeft : 0);
  let right = Math.min(wr.right, vv ? vv.offsetLeft + vv.width : window.innerWidth);
  let top = vv ? vv.offsetTop : 0;
  let bottom = vv ? vv.offsetTop + vv.height : window.innerHeight;
  if (sc) {
    const sr = sc.getBoundingClientRect();
    left = Math.max(left, sr.left + sc.clientLeft);
    right = Math.min(right, sr.left + sc.clientLeft + sc.clientWidth);
    top = Math.max(top, sr.top + sc.clientTop);
    bottom = Math.min(bottom, sr.top + sc.clientTop + sc.clientHeight);
  }
  return { left: left - wr.left, right: right - wr.left, top: top - wr.top, bottom: bottom - wr.top };
}

/**
 * 実測した大きさで置く浮かぶ部品(道具・札・ポップオーバー)。描いたあと(画面に出る前)に大きさを測り、見えている範囲の内側に置く。
 * 置き直すのは、描き直しのときと、キャンバスのスクロール・大きさの変化(編集パネルの開閉・幅)・画面の大きさの変化(画面キーボードを含む)のとき。
 * 変化は 1 フレームに 1 回にまとめ、同じ結果なら何も更新しない。向きの選び直し(上・下)と範囲の内側への寄せは、最初に置くときと同じ決まり(placeFloating)。
 * target = 選んだ文字の四角(wrapper の座標)。below = 下を先に試す(タッチ)。widthFor = 見えている範囲の幅から、部品の幅を決める(ポップオーバー)。
 * capHeight = 高さを実際に見えている範囲の内側に抑える(ポップオーバー。下限は置かない。中身が長いときは、中で動かす)。
 *   中は 2 通り: 「本体(data-floating-body)だけが動き、下のボタンの行(data-floating-foot)は固定」と、
 *   本体で欄が 1 つも見えない高さ(ボタンの行 + 余白 + 欄 1 つぶんに足りない)のときの「全体が 1 つのスクロール(data-short)」。
 *   どちらでも、フォーカスのある欄が動く枠の外に隠れたら、置き直しのたびに、その枠の中の見える位置へ運ぶ(revealFocus。枠の中だけ。キャンバスは動かさない)。
 * hideOutside = 選んだ文字が見えている範囲の外へ出たら隠す(道具・札)。隠れているあいだは、フォーカスも押す面も残さない(visibility: hidden + inert)。
 * ポップオーバーは隠さない: 開いているあいだは、範囲の内側にとどめる(選んだ文字が見えなくなっても閉じない)
 */
function Floating({
  wrapper,
  target,
  below,
  widthFor,
  capHeight = false,
  hideOutside = false,
  children,
  ...rest
}: { wrapper: HTMLElement; target: Rect; below: boolean; widthFor?: (frameWidth: number) => number; capHeight?: boolean; hideOutside?: boolean } & Omit<React.HTMLAttributes<HTMLDivElement>, "style">) {
  const ref = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState<{ left: number; top: number; width?: number; maxHeight?: number; shown: boolean; short: boolean } | null>(null);
  const placed = useRef("");
  const place = useRef<() => void>(() => {});
  // 置くまでは見えない(opacity: 0。visibility だと、開いた直後の入力へのフォーカスが効かない)。描くたびに測る(中身・幅が変わったときも置き直すため)
  useLayoutEffect(() => {
    place.current = () => {
      const el = ref.current;
      if (!el) return;
      const f = visibleIn(wrapper);
      const width = widthFor?.(f.right - f.left);
      const maxHeight = capHeight ? Math.max(0, Math.floor(f.bottom - f.top - 8)) : undefined;
      // 下のボタンの行を固定したまま、欄が 1 つ(44px)見える高さが無いときは、全体を 1 つのスクロールにする(上下の余白 24 + 間 12 + ボタンの行 + 欄 1 つ)
      const foot = el.querySelector<HTMLElement>("[data-floating-foot]");
      const short = maxHeight !== undefined && foot !== null && maxHeight < 24 + 12 + foot.offsetHeight + FIELD_MIN;
      const w = el.offsetWidth;
      const h = el.offsetHeight;
      const tr = { left: target.x, right: target.x + target.w, top: target.y, bottom: target.y + target.h };
      const shown = !hideOutside || (tr.right > f.left && tr.left < f.right && tr.bottom > f.top && tr.top < f.bottom);
      // 対象・大きさ・見えている範囲・表示が変わったときだけ置き直す(同じなら、何も更新しない)
      const key = [target.x, target.y, target.w, target.h, w, h, Math.round(f.left), Math.round(f.right), Math.round(f.top), Math.round(f.bottom), width ?? "", maxHeight ?? "", shown, short].join(",");
      if (placed.current === key) return;
      placed.current = key;
      const p = placeFloating(tr, { w, h }, f, below);
      setAt({ left: p.left, top: p.top, width, maxHeight, shown, short });
    };
    place.current();
    // 置き直しのあと(高さが変わった・モードが替わった・中のフォーカスが移ったあと)、フォーカスのある欄を動く枠の中の見える位置へ(同じなら何もしない)
    if (capHeight && ref.current) revealFocus(ref.current);
  });
  // キャンバスのスクロール・大きさ(編集パネルの開閉・幅)・画面の大きさ(画面キーボード = visualViewport)が変わったら、1 フレームに 1 回だけ置き直す
  useEffect(() => {
    let raf = 0;
    const bump = () => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        place.current();
      });
    };
    const sc = wrapper.closest<HTMLElement>("[data-lp-canvas]");
    const vv = window.visualViewport;
    sc?.addEventListener("scroll", bump, { passive: true });
    window.addEventListener("resize", bump);
    vv?.addEventListener("resize", bump);
    vv?.addEventListener("scroll", bump);
    const ro = new ResizeObserver(bump);
    ro.observe(wrapper);
    if (sc) ro.observe(sc);
    if (ref.current) ro.observe(ref.current);
    return () => {
      cancelAnimationFrame(raf);
      sc?.removeEventListener("scroll", bump);
      window.removeEventListener("resize", bump);
      vv?.removeEventListener("resize", bump);
      vv?.removeEventListener("scroll", bump);
      ro.disconnect();
    };
  }, [wrapper]);
  const hidden = at !== null && !at.shown;
  return (
    <div
      ref={ref}
      {...rest}
      inert={hidden || undefined}
      aria-hidden={hidden || undefined}
      data-short={at?.short ? "" : undefined}
      // パネルの中でフォーカスが移ったとき(Tab・クリック)も、動く枠の中の見える位置へ
      onFocusCapture={capHeight ? (e) => revealFocus(e.currentTarget) : undefined}
      style={{ left: at?.left ?? 0, top: at?.top ?? 0, width: at?.width ?? widthFor?.(Math.max(0, wrapper.clientWidth)), maxHeight: at?.maxHeight, opacity: at ? 1 : 0, visibility: hidden ? "hidden" : undefined }}
    >
      {children}
    </div>
  );
}

/** 欄 1 つぶんの高さ(入力・選ぶ欄は最大 44px) */
const FIELD_MIN = 44;

/**
 * 部品の中のフォーカスのある要素が、動く枠(data-short のときは部品全体、そうでなければ data-floating-body)の見える範囲の外なら、
 * その枠の中だけをスクロールして見える位置へ運ぶ(scrollIntoView は、外側のキャンバスも動かすので使わない)。枠の外(下のボタンの行)にフォーカスがあるときは何もしない
 */
function revealFocus(el: HTMLElement) {
  const active = document.activeElement as HTMLElement | null;
  if (!active || !el.contains(active)) return;
  const scroller = el.hasAttribute("data-short") ? el : el.querySelector<HTMLElement>("[data-floating-body]");
  if (!scroller || !scroller.contains(active) || scroller === active) return;
  const c = scroller.getBoundingClientRect();
  const a = active.getBoundingClientRect();
  const top = c.top + scroller.clientTop;
  const bottom = top + scroller.clientHeight;
  if (a.top < top) scroller.scrollTop += a.top - top;
  else if (a.bottom > bottom) scroller.scrollTop += Math.min(a.bottom - bottom, a.top - top);
}

/** ポップオーバーの中で Tab を回す(先頭で Shift + Tab なら最後へ、最後で Tab なら先頭へ。外へは出さない) */
function trapTab(e: React.KeyboardEvent<HTMLElement>) {
  const items = Array.from(e.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled), select, input:not([type="radio"]), input[type="radio"]:checked')).filter((x) => x.offsetParent !== null || x === document.activeElement);
  if (!items.length) return;
  const first = items[0];
  const last = items[items.length - 1];
  const now = document.activeElement;
  if (e.shiftKey && now === first) {
    e.preventDefault();
    last.focus();
  } else if (!e.shiftKey && now === last) {
    e.preventDefault();
    first.focus();
  } else if (!items.includes(now as HTMLElement)) {
    // フォーカスが中の目印(選んでいない種類の入力など)にあるときは、先頭・最後へ
    e.preventDefault();
    (e.shiftKey ? last : first).focus();
  }
}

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
    // ページの枠の大きさが変わったとき(編集パネルの開閉・幅の切り替え)は、文字の位置も動くので測り直す
    const ro = new ResizeObserver(schedule);
    if (wrapper) ro.observe(wrapper);
    return () => {
      ro.disconnect();
      cancelAnimationFrame(raf.current);
      document.removeEventListener("selectionchange", schedule);
      document.removeEventListener("focusin", schedule);
      document.removeEventListener("focusout", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, [measure, wrapper]);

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
      const init = l ? kindOf(l.href) : { kind: "page" as Kind, input: pages[0] ? pageValue(pages[0]) : "" };
      const start = l && s.start === s.end ? l.start : s.start;
      const end = l && s.start === s.end ? l.end : s.end;
      const next: Pop = { handle, start, end, rect: toRect(r, wr), existing: l?.href ?? null, kind: l ? init.kind : pages.length ? "page" : "url", input: l ? init.input : pages.length ? pageValue(pages[0]) : "", error: null };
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
    // 狭い画面では、下の編集パネルがキャンバスの下に並んで、見える範囲が狭い。ポップオーバー全体(反映・やめるのボタンまで)は、Floating が見える範囲の内側に置く
  }, [open]);

  if (!wrapper) return null;
  const keep = { onMouseDown: (e: React.MouseEvent) => e.preventDefault() };

  const doBold = (t: Tool) => {
    const r = t.handle.apply(toggleBold, { start: t.start, end: t.end });
    if (r === "limit") notice(t.bold ? LIMIT_MESSAGE.removeBold : LIMIT_MESSAGE.addBold);
  };
  const apply = (p: Pop, fn: Parameters<RichHandle["apply"]>[0], removing = false) => {
    const r = p.handle.apply(fn, { start: p.start, end: p.end });
    if (r === "limit") {
      setPop({ ...p, error: removing ? LIMIT_MESSAGE.removeLink : LIMIT_MESSAGE.addLink });
      return;
    }
    // 反映したあと、欄にフォーカスを戻す(選択範囲は apply が戻している)
    setPop(null);
    popRef.current = null;
  };

  return (
    <div ref={root} className="pointer-events-none absolute inset-0 z-50 font-sans" {...{ [RICH_UI_ATTR]: "" }}>
      {tool && !pop && (
        <Floating
          wrapper={wrapper}
          target={tool.rect}
          below={touch}
          hideOutside
          role="toolbar"
          aria-label="文字の装飾"
          className="pointer-events-auto absolute flex w-max flex-col items-center rounded-[10px] bg-white p-1 text-[#16181d] shadow-[0_4px_16px_rgba(0,0,0,0.18)]"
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
        </Floating>
      )}
      {chip && !pop && !tool && (
        <LinkChip
          wrapper={wrapper}
          chip={chip}
          pages={pages}
          touch={touch}
          keep={keep}
          onEdit={() => openPop(chip.handle, { start: chip.link.start, end: chip.link.start })}
          onRemove={() => {
            if (chip.handle.apply(removeLink) === "limit") notice(LIMIT_MESSAGE.removeLink);
          }}
        />
      )}
      {pop && (
        <Floating
          wrapper={wrapper}
          target={pop.rect}
          below
          widthFor={(fw) => (touch ? Math.max(200, fw - 16) : Math.min(340, Math.max(200, fw - 16)))}
          capHeight
          role="dialog"
          aria-label="リンクを付ける"
          className="pointer-events-auto absolute flex flex-col gap-3 rounded-xl bg-white p-3 text-[#16181d] shadow-[0_8px_28px_rgba(0,0,0,0.22)] data-short:overflow-y-auto data-short:overscroll-contain"
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.stopPropagation();
              close(true);
            } else if (e.key === "Tab") trapTab(e);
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
            onRemove={() => apply(pop, removeLink, true)}
            onCancel={() => close(true)}
          />
        </Floating>
      )}
    </div>
  );
}

/** 「開く」の行き先。ページへのリンクは、編集画面と同じ(下書きでも開ける)プレビュー。ページが無ければ開けない */
function openTarget(href: string, pages: readonly LinkPage[]): string | null {
  const id = pageHrefId(href);
  if (id === null) return href;
  return pages.some((p) => p.id === id) ? `/admin/lp-preview/${id}` : null;
}

function LinkChip({
  wrapper,
  chip,
  pages,
  touch,
  keep,
  onEdit,
  onRemove,
}: {
  wrapper: HTMLElement;
  chip: Chip;
  pages: readonly LinkPage[];
  touch: boolean;
  keep: { onMouseDown: (e: React.MouseEvent) => void };
  onEdit: () => void;
  onRemove: () => void;
}) {
  const href = chip.link.href;
  const shown = shownHref(href, pages);
  const short = shown.length > 28 ? `${shown.slice(0, 27)}…` : shown;
  const h = touch ? "h-11" : "h-9";
  const opens = openTarget(href, pages);
  return (
    <Floating
      wrapper={wrapper}
      target={chip.rect}
      below
      hideOutside
      role="group"
      aria-label="リンク"
      className={`pointer-events-auto absolute flex w-max max-w-[calc(100%-8px)] items-center gap-1 rounded-[10px] bg-white px-2 text-[12px] text-[#16181d] shadow-[0_4px_16px_rgba(0,0,0,0.18)] ${h}`}
      {...keep}
    >
      <span className="max-w-[180px] min-w-0 shrink truncate text-[#5b6068]" title={shown}>
        {short}
      </span>
      <button type="button" disabled={opens === null} className={`shrink-0 rounded-md px-2 hover:bg-[#eceef1] disabled:opacity-40 ${h}`} onClick={() => opens && window.open(opens, "_blank", "noopener,noreferrer")}>
        開く ↗
      </button>
      <button type="button" className={`shrink-0 rounded-md px-2 hover:bg-[#eceef1] ${h}`} onClick={onEdit}>
        編集
      </button>
      <button type="button" className={`shrink-0 rounded-md px-2 hover:bg-[#eceef1] ${h}`} onClick={onRemove}>
        外す
      </button>
    </Floating>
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
  // 入力欄はマウスで 36px・タッチで 44px。種類のタブとボタンの押す面は、マウスでも 44px(仕様 3.6.3「各 44px」)
  const fieldH = touch ? "min-h-11" : "min-h-9";
  const fieldCls = `field ${fieldH} w-full`;
  const h = "min-h-11";
  // 保存してある行き先のページが無い(消えた)ときも、選ぶ欄に出す(選び直すまで、そのまま残る)
  const missing = pop.kind === "page" && pop.input !== "" && !pages.some((p) => pageValue(p) === pop.input);
  return (
    <>
      {/* 中身が見える範囲より長いときは、ここだけが動く(下のボタンの行は固定)。欄が 1 つも見えない高さのときは、部品全体が 1 つのスクロール(data-short)になり、ここは動かない */}
      <div className="flex min-h-0 flex-col gap-3 overflow-y-auto overscroll-contain in-data-short:min-h-fit in-data-short:shrink-0 in-data-short:overflow-visible" data-floating-body>
        <div role="radiogroup" aria-label="リンクの種類" className="grid grid-cols-4 gap-1 text-[12px]">
          {KINDS.map((k) => (
            <label key={k.id} className={`flex cursor-pointer items-center justify-center rounded-md border border-[#d7dae0] px-1 text-center leading-tight has-checked:border-[#2f4bd8] has-checked:bg-[#eef0ff] has-focus-visible:outline-2 has-focus-visible:outline-[#2f4bd8] ${h}`}>
              <input
                type="radio"
                name="lp-rich-kind"
                className="sr-only"
                checked={pop.kind === k.id}
                onChange={() => onChange({ kind: k.id, input: k.id === "page" ? (pages[0] ? pageValue(pages[0]) : "") : "" })}
              />
              {k.label}
            </label>
          ))}
        </div>
        {pop.kind === "page" ? (
          pages.length ? (
            <select
              aria-label="ページ"
              className={fieldCls}
              value={pop.input}
              onChange={(e) => onChange({ input: e.target.value })}
              onKeyDown={(e) => {
                // Enter で反映(URL・電話・メールの入力欄と同じ)。開いたリストの中の Enter は、選ぶだけ(ブラウザに任せる)
                if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  onSubmit();
                }
              }}
            >
              {missing && <option value={pop.input}>（見つからないページ）</option>}
              {pages.map((p) => (
                <option key={p.id} value={pageValue(p)}>
                  {p.title || "(名前なし)"}（{pagePath(p)}）{p.published ? "" : " 未公開"}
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
          {pop.error ? <span className="text-[#dc2626]">{pop.error}</span> : "href" in built ? `できあがるリンク: ${shownHref(built.href, pages)}` : ""}
        </p>
      </div>
      <div className="flex shrink-0 flex-wrap items-center justify-end gap-2" data-floating-foot>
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
