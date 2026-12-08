"use client";

import { useEffect } from "react";

/**
 * 公開ページで、画面に入ったセクションから順に動きを付ける(動きそのものは lp-motion.css)。
 * 最初のセクションは CSS だけで読み込み時に動く。2 つ目からは、画面に入ったときに data-lp-in を付ける。
 * ここが動くまでは何も隠さない(スクリプトが止まっても中身は見える)。最初から画面に見えているセクションは、ちらつかないよう動かさない
 */
export function LpMotion() {
  useEffect(() => {
    if (typeof IntersectionObserver !== "function") return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          e.target.setAttribute("data-lp-in", "");
          io.unobserve(e.target);
        }
      },
      // 画面の下の 1 割に入っただけでは動かさない(動き始めが見えるように)
      { rootMargin: "0px 0px -10% 0px" },
    );
    for (const root of document.querySelectorAll<HTMLElement>("[data-lp-motion]")) {
      // ページ間のナビがあるページは、セクションが <main>(display: contents)の中に並ぶ
      const sections = Array.from(root.children)
        .flatMap((el) => (el.tagName === "MAIN" ? Array.from(el.children) : [el]))
        .filter((el) => el.tagName === "SECTION")
        .slice(1);
      for (const s of sections) {
        if (s.hasAttribute("data-lp-in") || s.hasAttribute("data-lp-static")) continue;
        const r = s.getBoundingClientRect();
        if (r.top < window.innerHeight && r.bottom > 0) s.setAttribute("data-lp-static", "");
        else io.observe(s);
      }
      root.setAttribute("data-lp-motion-ready", "");
    }
    const stopParallax = parallaxFallback();
    return () => {
      io.disconnect();
      stopParallax();
    };
  }, []);
  return null;
}

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const easeOut = (t: number) => 1 - (1 - t) ** 2; // ease-out-quad(起き上がり。lp-parallax.css と同じ曲線)
const easeIn = (t: number) => t ** 2; // ease-in-quad(下がり)
/** カードが起き上がる・下がる間の長さ(画面の高さに対して。lp-parallax.css の 45vh と同じ) */
const SPAN = 0.45;

/**
 * パララックスの動きを、スクロール連動の CSS(animation-timeline)に対応しないブラウザ(古い Safari・Firefox)で、スクリプトで動かす。
 * lp-parallax.css と同じ計算で、背景に --lpp-p1 / --lpp-pall、カードに --lpp-in / --lpp-out を書く(見た目は CSS の側)。
 * 対応するブラウザ・「視差効果を減らす」設定では何もしない。戻り値は止める関数
 */
function parallaxFallback(): () => void {
  if (typeof CSS !== "undefined" && CSS.supports?.("animation-timeline: scroll()")) return () => {};
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return () => {};
  const roots = Array.from(document.querySelectorAll<HTMLElement>('[data-lp-motion][data-lp-layout="parallax"][data-lpp-depth]'));
  if (!roots.length) return () => {};
  const items = roots.map((root) => {
    root.setAttribute("data-lpp-js", "");
    const photo = root.dataset.lpBackdrop === "photo";
    let first = true;
    const cards = Array.from(root.children).filter((el): el is HTMLElement => {
      if (el.tagName === "FOOTER") return true;
      if (el.tagName !== "SECTION") return false;
      const isFirst = first;
      first = false;
      return !(photo && isFirst); // 写真の背景があるときの最初のセクションは窓(カードではない)
    });
    return { root, backdrop: root.querySelector<HTMLElement>(".lp-backdrop"), cards };
  });

  let frame = 0;
  const update = () => {
    frame = 0;
    const vh = window.innerHeight;
    const max = document.documentElement.scrollHeight - vh;
    const y = window.scrollY;
    for (const { root, backdrop, cards } of items) {
      backdrop?.style.setProperty("--lpp-p1", clamp01(y / vh).toFixed(4));
      backdrop?.style.setProperty("--lpp-pall", (max > 0 ? clamp01(y / max) : 0).toFixed(4));
      // カードの位置は、動きで変わらない値(offsetTop)から出す(getBoundingClientRect は自分の動きの分だけずれる)
      const top0 = root.getBoundingClientRect().top;
      for (const c of cards) {
        const top = top0 + c.offsetTop;
        const bottom = top + c.offsetHeight;
        const enter = clamp01((vh - top) / (SPAN * vh));
        const leave = clamp01((SPAN * vh - bottom) / (SPAN * vh));
        c.toggleAttribute("data-lpp-rest", enter === 1 && leave === 0);
        c.style.setProperty("--lpp-in", easeOut(enter).toFixed(4));
        c.style.setProperty("--lpp-out", easeIn(leave).toFixed(4));
      }
    }
  };
  const request = () => {
    if (!frame) frame = requestAnimationFrame(update);
  };
  update();
  window.addEventListener("scroll", request, { passive: true });
  window.addEventListener("resize", request);
  return () => {
    window.removeEventListener("scroll", request);
    window.removeEventListener("resize", request);
    if (frame) cancelAnimationFrame(frame);
    for (const { root } of items) root.removeAttribute("data-lpp-js");
  };
}
