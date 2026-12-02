"use client";

import { useLayoutEffect, useRef } from "react";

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
  onChange,
  onFocus,
}: {
  value: string;
  as: "h1" | "h2" | "p" | "span";
  className?: string;
  placeholder: string;
  multiline: boolean;
  onChange: (v: string) => void;
  onFocus?: () => void;
}) {
  const ref = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (el && norm(el.innerText) !== value) el.innerText = value;
  }, [value]);

  const Tag = as;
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
      onInput={(e: React.FormEvent<HTMLElement>) => {
        const el = e.currentTarget;
        let v = norm(el.innerText);
        if (!multiline) v = v.replace(/\n+/g, " ");
        // すべて消したとき、ブラウザが残す <br> も消す(空の案内を出すため)
        if (v === "" || v === "\n") {
          el.innerHTML = "";
          v = "";
        }
        onChange(v);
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
        document.execCommand("insertText", false, t);
      }}
      onDrop={(e: React.DragEvent<HTMLElement>) => e.preventDefault()}
    />
  );
}
