"use client";

// LP のヘッダー(スクロールすると上に出る帯)。見た目と動きは lp-header.css。
// LP の外枠(LpRoot)の中に、高さ 0 の sticky の枠を置き、その中に帯を重ねる。
// position: fixed にしないのは、LpRoot がコンテナクエリの基準(contain: inline-size)で fixed の基準にもなってしまうため。
// sticky なので、公開ページ(ページのスクロール)でも編集画面(枠の中のスクロール)でも、上に止まる。
//
// いつ出すか(header.show):
//   hero = 最初のセクションの下端が帯の下を過ぎたら / up = それに加えて、上へ戻っているときだけ / always = いつも
// 編集画面でヘッダーの設定を開いている間(editing.selected)は、いつも出す
import { type MouseEvent, useEffect, useId, useRef, useState } from "react";
import type { LpHeader as HeaderSettings, LpHeaderView, LpMotionId } from "@/lp/core/doc";
import { lpSectionAnchor } from "@/lp/core/doc";
import type { LpNavFit, LpNavItem } from "@/lp/core/site";
import { watchMenuButton } from "./menu-fit";

type Link = { id: string; label: string };

/** ページどうしのリンク(複数ページのサイト)。ページ内のリンク(links)の代わりに、これを渡す */
export type LpHeaderPages = {
  items: LpNavItem[];
  /** 横に並べられるか(md = 幅 768px から / lg = 幅 1024px から / menu = いつもメニューのボタン) */
  fit: LpNavFit;
  /** 最初からメニューを開いた形で出す(設定画面の見え方) */
  initialOpen?: boolean;
};

/** 帯の高さ(これより上に最初のセクションの下端が来たら「過ぎた」) */
const BAR_H = 64;
/** 上へ戻ったと見なすスクロールの量 */
const UP_SLOP = 8;

/** スクロールする枠(編集画面の枠)。ページ自体がスクロールするなら null */
function scrollParent(el: HTMLElement): HTMLElement | null {
  for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
    const o = getComputedStyle(p).overflowY;
    if ((o === "auto" || o === "scroll") && p.scrollHeight > p.clientHeight) return p;
  }
  return null;
}

export function LpHeader({
  header,
  view,
  links,
  motion,
  editing,
  pages,
}: {
  header: Pick<HeaderSettings, "show" | "style" | "tone" | "progress">;
  /** 中身(サーバーで headerView で決めたもの。お店の情報をまるごと渡さない) */
  view: LpHeaderView;
  links: Link[];
  motion: LpMotionId;
  /** 編集画面: リンクでは移動せず onJump、帯を押すと onEdit。selected = ヘッダーの設定を開いている。onNavClick = ページ間のリンクを押した(移動はしない) */
  editing?: { selected: boolean; onEdit: () => void; onJump: (id: string) => void; onNavClick?: () => void };
  /** ページどうしのリンク(あれば、links は使わない) */
  pages?: LpHeaderPages;
}) {
  const wrap = useRef<HTMLDivElement>(null);
  const nav = useRef<HTMLElement>(null);
  const menuBtn = useRef<HTMLButtonElement>(null);
  const sheetId = useId();
  const [past, setPast] = useState(false);
  const [up, setUp] = useState(false);
  const [active, setActive] = useState<string | null>(null);
  const [menu, setMenu] = useState(pages?.initialOpen === true);
  const [bar, setBar] = useState<{ x: number; w: number } | null>(null);
  const linkKey = links.map((l) => l.id).join(",");

  const shown = !!editing?.selected || header.show === "always" || (past && (header.show === "hero" || up));

  // スクロールに合わせて: 最初のセクションを過ぎたか・上へ戻っているか・いまどのセクションか・読み進み(古いブラウザ用)
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const root = el.closest<HTMLElement>("[data-lp-root]");
    const scroller = scrollParent(el);
    const target: HTMLElement | Window = scroller ?? window;
    const y = () => (scroller ? scroller.scrollTop : window.scrollY);
    const timeline = typeof CSS !== "undefined" && !!CSS.supports?.("animation-timeline: scroll()");
    const ids = linkKey ? linkKey.split(",") : [];
    let lastY = y();
    let frame = 0;
    const update = () => {
      frame = 0;
      const top = scroller ? scroller.getBoundingClientRect().top : 0;
      const vh = scroller ? scroller.clientHeight : window.innerHeight;
      const first = root?.querySelector("section");
      setPast(first ? first.getBoundingClientRect().bottom - top < BAR_H : true);
      const now = y();
      if (Math.abs(now - lastY) > UP_SLOP) {
        setUp(now < lastY);
        lastY = now;
      }
      let current: string | null = null;
      for (const id of ids) {
        const t = document.getElementById(lpSectionAnchor(id));
        if (t && t.getBoundingClientRect().top - top <= vh * 0.35) current = id;
      }
      setActive(current);
      if (!timeline) {
        const max = (scroller ? scroller.scrollHeight : document.documentElement.scrollHeight) - vh;
        el.style.setProperty("--lph-progress", String(max > 0 ? Math.min(1, Math.max(0, now / max)) : 0));
      }
    };
    const request = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    target.addEventListener("scroll", request, { passive: true });
    window.addEventListener("resize", request);
    return () => {
      target.removeEventListener("scroll", request);
      window.removeEventListener("resize", request);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [linkKey]);

  // いまのセクションのリンクの下に線を滑らせる
  useEffect(() => {
    const a = active ? nav.current?.querySelector<HTMLElement>(`[data-link="${active}"]`) : null;
    setBar(a ? { x: a.offsetLeft, w: a.offsetWidth } : null);
  }, [active, linkKey, shown]);

  // スマホのメニュー: 外を押す・Esc で閉じる。ヘッダーが隠れたら閉じる
  useEffect(() => {
    if (!menu) return;
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !wrap.current?.contains(e.target as Node)) {
        // フォーカスがメニューの中にあったか(閉じると、メニューの面は inert になり、フォーカスが本文の先頭へ落ちる)
        const inside = wrap.current?.contains(document.activeElement) === true;
        setMenu(false);
        // Esc で閉じたら、開いたボタンへフォーカスを戻す(ページ間のメニュー)
        if (e instanceof KeyboardEvent && pages) menuBtn.current?.focus();
        // 外を押して閉じたとき: 押した先が操作できる部品ならそこへ移る(そのまま)。メニューの面が閉じたあとも本文の先頭に落ちたままなら、開いたボタンへ戻す
        // (面が inert になるのは再描画のあと。すぐ見ると、まだ面の中にフォーカスがあるので、少し待つ)
        else if (!(e instanceof KeyboardEvent) && inside) {
          setTimeout(() => {
            const a = document.activeElement;
            if (!a || a === document.body || wrap.current?.querySelector(".lp-header-sheet")?.contains(a)) menuBtn.current?.focus({ preventScroll: true });
          }, 60);
        }
      }
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
    };
  }, [menu, pages]);
  const menuOpen = menu && shown;

  // メニューを開いたまま、幅が横並びの側へ広がった(ウィンドウの幅・編集画面のキャンバスの幅のどちらでも): ボタンが CSS で隠れるので、メニューを閉じる
  // (閉じないと、見えないメニューのために、本文の inert とフォーカスの制御が残る)。見方は ./menu-fit.ts
  useEffect(() => {
    if (!menu) return;
    const root = wrap.current?.closest<HTMLElement>("[data-lp-root]");
    if (!root) return;
    // 幅が広がってメニューの面が隠れると、その時点でフォーカスは本文の先頭へ落ちている。落ちる前にメニューの中にあったかを、フォーカスの動きで覚えておく(開いた直後は中にある)
    let inside = true;
    const track = (e: FocusEvent) => {
      inside = wrap.current?.contains(e.target as Node) === true;
    };
    document.addEventListener("focusin", track);
    const stop = watchMenuButton(
      root,
      () => menuBtn.current,
      () => {
        // メニューの中にあったなら、横に並んだナビの先頭のリンクへ(ボタンもメニューの面も使えなくなる)
        const target = inside ? wrap.current?.querySelector<HTMLElement>(".lp-header-pnav a, .lp-header-nav a") : null;
        setMenu(false);
        target?.focus({ preventScroll: true });
      },
    );
    return () => {
      document.removeEventListener("focusin", track);
      stop();
    };
  }, [menu]);

  // ページ間のメニューを開いている間: フォーカスをメニューの中に閉じ込める(ほかの部分は inert にして、Tab を端で折り返す)。開いたら最初のリンクへ
  const pagesOn = pages !== undefined;
  useEffect(() => {
    if (!pagesOn || !menuOpen) return;
    const el = wrap.current;
    const root = el?.closest<HTMLElement>("[data-lp-root]");
    if (!el || !root) return;
    const others = Array.from(root.children).filter((c): c is HTMLElement => c instanceof HTMLElement && c !== el);
    for (const c of others) c.inert = true;
    el.querySelector<HTMLElement>(".lp-header-sheet a")?.focus({ preventScroll: true });
    const trap = (e: KeyboardEvent) => {
      if (e.key !== "Tab") return;
      const items = Array.from(el.querySelectorAll<HTMLElement>("a[href], button:not([disabled])")).filter((x) => x.getClientRects().length > 0 && !x.closest("[inert]") && !x.classList.contains("lp-skip"));
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", trap);
    return () => {
      document.removeEventListener("keydown", trap);
      for (const c of others) c.inert = false;
    };
  }, [pagesOn, menuOpen]);

  const jump = (e: MouseEvent, id: string) => {
    setMenu(false);
    e.preventDefault();
    if (editing) {
      e.stopPropagation();
      editing.onJump(id);
      return;
    }
    const t = document.getElementById(lpSectionAnchor(id));
    if (!t) return;
    t.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
    history.replaceState(null, "", `#${lpSectionAnchor(id)}`);
  };
  const toTop = (e: MouseEvent) => {
    e.preventDefault();
    if (editing) return;
    window.scrollTo({ top: 0, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  };

  const { name, logo, cta, tel, instagram: ig, hours } = view;

  return (
    <div ref={wrap} className="lp-header-wrap" data-lp-header-wrap>
      {/* ページ間のメニューがあるページ: 先頭のスキップリンク(画面の外に隠し、フォーカスしたときだけ出す)。編集画面には出さない */}
      {pages && !editing && (
        <a href="#lp-main" className="lp-skip">
          本文へ移動
        </a>
      )}
      <header
        className="lp-header"
        data-style={header.style}
        data-tone={header.tone}
        data-motion={motion}
        data-pages={pages ? "" : undefined}
        data-fit={pages?.fit}
        data-shown={shown ? "" : undefined}
        data-selected={editing?.selected ? "" : undefined}
        data-editing={editing ? "" : undefined}
        inert={!shown}
        aria-hidden={!shown}
        onClick={
          editing
            ? (e) => {
                e.stopPropagation();
                editing.onEdit();
              }
            : undefined
        }
      >
        <div className="lp-header-inner">
          {logo || name ? (
            <a
              href={pages ? (pages.items.find((i) => i.home)?.href ?? "/") : "#"}
              className="lp-header-brand"
              onClick={pages ? undefined : toTop}
              aria-label={pages ? `${name || "ページ"}のトップへ` : `${name || "ページ"}の先頭へ`}
            >
              {logo ? (
                // eslint-disable-next-line @next/next/no-img-element -- お店がアップロードしたロゴ(大きさが決まっていないので img で出す)
                <img src={logo} alt={name} />
              ) : (
                <span>{name}</span>
              )}
            </a>
          ) : editing ? (
            // 店名が未設定。編集画面でだけ、そうと分かる表示にする(公開ページには仮の文字を出さない)
            <span className="lp-header-brand lp-header-brand-unset" title="設定 → 店舗情報で店名を入れると、ここに出ます">
              <span>店名が未設定です（設定 → 店舗情報）</span>
            </span>
          ) : (
            <span className="lp-header-brand" aria-hidden />
          )}
          {pages && pages.items.length > 0 && (
            <nav className="lp-header-pnav" aria-label="メインメニュー">
              {pages.items.map((it) => (
                <a key={it.id} href={it.href} className="lp-header-plink" aria-current={it.current ? "page" : undefined} onClick={editing?.onNavClick ? () => editing.onNavClick?.() : undefined}>
                  {it.label}
                  {it.draft && <span className="lp-header-draft">未公開</span>}
                </a>
              ))}
            </nav>
          )}
          {!pages && links.length > 0 && (
            <nav ref={nav} className="lp-header-nav" aria-label="ページ内のリンク">
              {links.map((l) => (
                <a key={l.id} href={`#${lpSectionAnchor(l.id)}`} className="lp-header-link" data-link={l.id} aria-current={active === l.id ? "location" : undefined} onClick={(e) => jump(e, l.id)}>
                  {l.label}
                </a>
              ))}
              <span className="lp-header-indicator" style={bar ? { width: bar.w, transform: `translateX(${bar.x}px)` } : { width: 0, opacity: 0 }} aria-hidden />
            </nav>
          )}
          <div className="lp-header-actions">
            {hours && <span className="lp-header-hours">{hours}</span>}
            {tel && (
              <a href={tel.href} className="lp-header-icon lp-header-tel" aria-label={`電話をかける（${tel.number}）`}>
                <PhoneIcon />
                <span className="lp-header-tel-num">{tel.number}</span>
              </a>
            )}
            {ig && (
              <a href={ig} target="_blank" rel="noopener noreferrer" className="lp-header-icon" aria-label="Instagram">
                <InstagramIcon />
              </a>
            )}
            {cta && (
              <a href={cta.href} {...(cta.external ? { target: "_blank", rel: "noopener noreferrer" } : {})} className="lp-header-cta" data-lp-btn>
                {cta.label}
              </a>
            )}
            {(pages ? pages.items.length > 0 : links.length > 0) && (
              <button
                ref={menuBtn}
                type="button"
                className="lp-header-icon lp-header-menu-btn"
                aria-expanded={menuOpen}
                aria-controls={pages ? sheetId : undefined}
                aria-label={menuOpen ? "メニューを閉じる" : "メニューを開く"}
                onClick={(e) => {
                  e.stopPropagation();
                  setMenu((v) => !v);
                }}
              >
                {menuOpen ? <CloseIcon /> : <MenuIcon />}
              </button>
            )}
          </div>
        </div>
        {header.progress && <span className="lp-header-progress" aria-hidden />}
      </header>
      {pages && pages.items.length > 0 && (
        <nav id={sheetId} className="lp-header-sheet" data-pages data-fit={pages.fit} data-tone={header.tone} data-style={header.style} data-motion={motion} data-open={menuOpen ? "" : undefined} inert={!menuOpen} aria-label="メニュー">
          {pages.items.map((it, i) => (
            <a key={it.id} href={it.href} style={{ "--i": i } as React.CSSProperties} aria-current={it.current ? "page" : undefined} onClick={editing?.onNavClick ? () => editing.onNavClick?.() : () => setMenu(false)}>
              <span>
                {it.label}
                {it.draft && <span className="lp-header-draft">未公開</span>}
              </span>
              {it.current && <CheckIcon />}
            </a>
          ))}
        </nav>
      )}
      {!pages && links.length > 0 && (
        <div className="lp-header-sheet" data-tone={header.tone} data-style={header.style} data-motion={motion} data-open={menuOpen ? "" : undefined} inert={!menuOpen}>
          {links.map((l, i) => (
            <a key={l.id} href={`#${lpSectionAnchor(l.id)}`} style={{ "--i": i } as React.CSSProperties} aria-current={active === l.id ? "location" : undefined} onClick={(e) => jump(e, l.id)}>
              {l.label}
            </a>
          ))}
        </div>
      )}
    </div>
  );
}

const svg = { viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.7, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true } as const;
function PhoneIcon() {
  return (
    <svg {...svg}>
      <path d="M5 4h3l1.5 4-2 1.2a11 11 0 0 0 5.3 5.3L14 12.5l4 1.5v3a2 2 0 0 1-2.2 2A16 16 0 0 1 3 6.2 2 2 0 0 1 5 4z" />
    </svg>
  );
}
function InstagramIcon() {
  return (
    <svg {...svg}>
      <rect x="3.5" y="3.5" width="17" height="17" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.2" cy="6.8" r="0.6" fill="currentColor" />
    </svg>
  );
}
function MenuIcon() {
  return (
    <svg {...svg}>
      <path d="M4 7h16M4 12h16M4 17h16" />
    </svg>
  );
}
function CheckIcon() {
  return (
    <svg {...svg} strokeWidth={2.2} className="lp-header-check">
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </svg>
  );
}
function CloseIcon() {
  return (
    <svg {...svg}>
      <path d="M6 6l12 12M18 6L6 18" />
    </svg>
  );
}
