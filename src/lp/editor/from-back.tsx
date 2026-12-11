"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { parseSeoFrom, seoFromBack } from "@/lp/core/seo-from";

/**
 * 「検索での見つかりやすさ」の「直す」で設定の画面へ来たときの、元の場所へ戻る札。?from= が決まった形(lp-数字 / lpd-数字)のときだけ出し、ほかは無視する。
 * 直す欄(URL の # の先)があれば、そこへフォーカスして 3 秒だけ囲む
 */
export function LpFromBack({ from }: { from?: string | string[] }) {
  const f = parseSeoFrom(Array.isArray(from) ? undefined : from);
  const key = f ? `${f.kind}-${f.id}` : "";
  const timer = useRef(0);
  useEffect(() => {
    if (!key) return;
    const id = decodeURIComponent(window.location.hash.slice(1));
    const el = id ? document.getElementById(id) : null;
    if (!el) return;
    el.scrollIntoView({ block: "center" });
    el.focus({ preventScroll: true });
    el.classList.add("seo-hl");
    timer.current = window.setTimeout(() => el.classList.remove("seo-hl"), 3000);
    return () => {
      window.clearTimeout(timer.current);
      el.classList.remove("seo-hl");
    };
  }, [key]);
  if (!f) return null;
  const back = seoFromBack(f);
  return (
    <p>
      <Link href={back.href} className="btn-secondary h-11! px-5! text-[14px]!" data-seo-from-back>
        {back.label}
      </Link>
    </p>
  );
}
