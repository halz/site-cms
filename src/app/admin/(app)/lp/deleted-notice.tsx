"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

/**
 * 削除のあとの知らせ(「ページを削除しました。」)。削除のあと(URL に ?deleted=1 がついているとき)だけ出し、
 * 出したら URL から ?deleted=1 を外す(画面は読み込み直さない)。この表示の間は、知らせは残る。再読み込みでは、もう出ない
 */
export function DeletedNotice() {
  // ?deleted=1 がちょうど 1 つのときだけ(?deleted=1&deleted=2 などでは出さない)
  const values = useSearchParams().getAll("deleted");
  const marked = values.length === 1 && values[0] === "1";
  // 出したら、この表示の間は消さない(URL から外したあとも残す)
  const [shown, setShown] = useState(marked);
  if (marked && !shown) setShown(true);
  useEffect(() => {
    if (!marked) return;
    const u = new URL(window.location.href);
    u.searchParams.delete("deleted");
    window.history.replaceState(window.history.state, "", `${u.pathname}${u.search}${u.hash}`);
  }, [marked]);
  if (!shown) return null;
  return (
    <p role="status" className="banner-success" data-lp-deleted>
      ページを削除しました。
    </p>
  );
}
