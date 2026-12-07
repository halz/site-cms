"use client";

// LP のヘッダー(スクロールすると上に出る帯)。見た目と動きは lp-header.css。
// LP の外枠(LpRoot)の中に、高さ 0 の sticky の枠を置き、その中に帯を重ねる。
// position: fixed にしないのは、LpRoot がコンテナクエリの基準(contain: inline-size)で fixed の基準にもなってしまうため。
// sticky なので、公開ページ(ページのスクロール)でも編集画面(枠の中のスクロール)でも、上に止まる。
//
// いつ出すか(header.show):
//   hero = 最初のセクションの下端が帯の下を過ぎたら / up = それに加えて、上へ戻っているときだけ / always = いつも
// 編集画面でヘッダーの設定を開いている間(editing.selected)は、いつも出す
import { type MouseEvent, useEffect, useRef, useState } from "react";
import type { LpHeader as HeaderSettings, LpHeaderView, LpMotionId } from "@/lp/core/doc";
import { lpSectionAnchor } from "@/lp/core/doc";

type Link = { id: string; label: string };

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
}: {
  header: Pick<HeaderSettings, "show" | "style" | "tone" | "progress">;
  /** 中身(サーバーで headerView で決めたもの。お店の情報をまるごと渡さない) */
  view: LpHeaderView;
  links: Link[];
  motion: LpMotionId;
  /** 編集画面: リンクでは移動せず onJump、帯を押すと onEdit。selected = ヘッダーの設定を開いている */
  editing?: { selected: boolean; onEdit: () => void; onJump: (id: string) => void };
}) {
  const wrap = useRef<HTMLDivElement>(null);
  const nav = useRef<HTMLElement>(null);
  const [past, setPast] = useState(false);
  const [up, setUp] = useState(false);
  const [active, setActive] = useState<string | null>(null);
  const [menu, setMenu] = useState(false);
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
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !wrap.current?.contains(e.target as Node)) setMenu(false);
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
    };
  }, [menu]);
  const menuOpen = menu && shown;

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
      <header
        className="lp-header"
        data-style={header.style}
        data-tone={header.tone}
        data-motion={motion}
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
            <a href="#" className="lp-header-brand" onClick={toTop} aria-label={`${name || "ページ"}の先頭へ`}>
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
          {links.length > 0 && (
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
            {links.length > 0 && (
              <button
                type="button"
                className="lp-header-icon lp-header-menu-btn"
                aria-expanded={menuOpen}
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
      {links.length > 0 && (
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
function CloseIcon() {
  return (
    <svg {...svg}>
      <path d="M6 6l12 12M18 6L6 18" />
    </svg>
  );
}
