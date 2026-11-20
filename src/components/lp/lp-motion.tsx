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
      const sections = Array.from(root.children).filter((el) => el.tagName === "SECTION").slice(1);
      for (const s of sections) {
        if (s.hasAttribute("data-lp-in") || s.hasAttribute("data-lp-static")) continue;
        const r = s.getBoundingClientRect();
        if (r.top < window.innerHeight && r.bottom > 0) s.setAttribute("data-lp-static", "");
        else io.observe(s);
      }
      root.setAttribute("data-lp-motion-ready", "");
    }
    return () => io.disconnect();
  }, []);
  return null;
}
