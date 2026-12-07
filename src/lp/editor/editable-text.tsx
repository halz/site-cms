"use client";

import { useLayoutEffect, useRef } from "react";
import { clampText } from "@/lp/core/edit";

// LP の文章を、表示されている場所でそのまま書き換える欄(contentEditable)。
// 中身は React に描かせず、値が外から変わったとき(元に戻す・サイドバーでの入力)だけ書き換える。
// 打っている最中に React が描き直すと、カーソルが先頭に飛んでしまうため。

/** ブラウザが入れる「改行しない空白」は、ふつうの空白として扱う */
const norm = (s: string) => s.replace(/ /g, " ").replace(/\r/g, "");

export function EditableText({
  value,
  as,
  className = "",
  placeholder,
  multiline,
  maxLength = null,
  onChange,
  onFocus,
}: {
  value: string;
  as: "h1" | "h2" | "p" | "span";
  className?: string;
  placeholder: string;
  multiline: boolean;
  /** 入れられる最大の文字数(保存するときに切られる長さ)。打つ・貼る・日本語入力の確定のどれでも、ここで止める */
  maxLength?: number | null;
  onChange: (v: string) => void;
  onFocus?: () => void;
}) {
  const ref = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (el && norm(el.innerText) !== value) el.innerText = value;
  }, [value]);

  const composing = useRef(false);
  const Tag = as;

  /** 中身が上限を超えていたら、上限で切って画面にも反映する(保存される値と、画面の値を同じにする) */
  const enforce = (el: HTMLElement): string => {
    let v = norm(el.innerText);
    if (!multiline) v = v.replace(/\n+/g, " ");
    // すべて消したとき、ブラウザが残す <br> も消す(空の案内を出すため)
    if (v === "" || v === "\n") {
      el.innerHTML = "";
      return "";
    }
    const cut = clampText(v, maxLength);
    if (cut !== v) {
      el.innerText = cut;
      // カーソルは末尾へ
      const sel = window.getSelection();
      if (sel) {
        const r = document.createRange();
        r.selectNodeContents(el);
        r.collapse(false);
        sel.removeAllRanges();
        sel.addRange(r);
      }
    }
    return cut;
  };
  /** あと何文字入れられるか(選択している文字は置き換わるので数えない) */
  const room = (el: HTMLElement): number => {
    if (maxLength === null) return Infinity;
    const sel = window.getSelection();
    const picked = sel && sel.rangeCount && el.contains(sel.anchorNode) ? sel.toString().length : 0;
    return maxLength - (norm(el.innerText).length - picked);
  };
  return (
    <Tag
      ref={(el: HTMLElement | null) => {
        ref.current = el;
      }}
      contentEditable="plaintext-only"
      suppressContentEditableWarning
      spellCheck={false}
      role="textbox"
      aria-multiline={multiline}
      aria-label={placeholder}
      data-placeholder={placeholder}
      onFocus={onFocus}
      className={`${className} cursor-text rounded-[3px] whitespace-pre-wrap outline-offset-4 empty:inline-block empty:min-w-[6em] empty:before:opacity-40 empty:before:content-[attr(data-placeholder)] hover:outline-1 hover:outline-primary/60 hover:outline-dashed focus:outline-2 focus:outline-primary focus:outline-solid`}
      onCompositionStart={() => {
        composing.current = true;
      }}
      // 日本語入力は、確定するまで文字数を数えない(途中で切ると変換が壊れる)。確定した時点で上限で切る
      onCompositionEnd={(e: React.CompositionEvent<HTMLElement>) => {
        composing.current = false;
        onChange(enforce(e.currentTarget));
      }}
      onBeforeInput={(e: React.FormEvent<HTMLElement>) => {
        const ev = e.nativeEvent as InputEvent;
        if (composing.current || ev.isComposing || ev.inputType !== "insertText" || !ev.data) return;
        const left = room(e.currentTarget);
        if (ev.data.length <= left) return;
        // 入りきらない分は入れない(入る分だけ入れる)
        e.preventDefault();
        if (left > 0) document.execCommand("insertText", false, clampText(ev.data, left));
      }}
      onInput={(e: React.FormEvent<HTMLElement>) => {
        if (composing.current || (e.nativeEvent as InputEvent).isComposing) return;
        onChange(enforce(e.currentTarget));
      }}
      onKeyDown={(e: React.KeyboardEvent<HTMLElement>) => {
        if (e.key === "Enter" && !multiline) e.preventDefault();
        if (e.key === "Escape") e.currentTarget.blur();
      }}
      // 貼り付けは文字だけ(書式や画像を持ち込まない)
      onPaste={(e: React.ClipboardEvent<HTMLElement>) => {
        e.preventDefault();
        let t = e.clipboardData.getData("text/plain");
        if (!multiline) t = t.replace(/\s*\n\s*/g, " ");
        // 入りきらない分は切る(貼ったあとの画面と保存される値を同じにする)
        const left = room(e.currentTarget);
        t = clampText(t, left === Infinity ? null : Math.max(0, left));
        if (t) document.execCommand("insertText", false, t);
      }}
      onDrop={(e: React.DragEvent<HTMLElement>) => e.preventDefault()}
    />
  );
}
