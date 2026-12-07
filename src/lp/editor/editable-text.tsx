"use client";

import { useEffect, useLayoutEffect, useRef } from "react";
import { clampText } from "@/lp/core/edit";
import { type Adapter, createEditable, fromDom, toDom } from "./editable-core";

// LP の文章を、表示されている場所でそのまま書き換える欄(contentEditable)。
// 中身は React に描かせず、値が外から変わったとき(元に戻す・サイドバーでの入力)だけ書き換える。
// 打っている最中に React が描き直すと、カーソルが先頭に飛んでしまうため。
// 上限に達したときの「止め方」は editable-core.ts(入力した位置の前後の文字は消さない)。ここは、その本物の欄(DOM)とのつなぎ

/** ブラウザが入れる「改行しない空白」は、ふつうの空白として扱う */
const norm = (s: string) => s.replace(/\u00a0/g, " ").replace(/\r/g, "");

/** 欄の中の文字の長さ(改行の <br> は 1 文字) */
const lengthOf = (n: Node): number => (n.nodeType === 3 ? (n as Text).data.length : n.nodeName === "BR" ? 1 : [...n.childNodes].reduce((a, c) => a + lengthOf(c), 0));
/** 欄の中の文字(<br> は \n)。innerText と違い、ブラウザが足す末尾の改行などに左右されない */
const textOf = (n: Node): string => (n.nodeType === 3 ? (n as Text).data : n.nodeName === "BR" ? "\n" : [...n.childNodes].map(textOf).join(""));
/** 欄の中の「打った文字」(末尾にブラウザが足す補助の改行は含めない。欄の中身と値の対応は editable-core の fromDom / toDom) */
const typedOf = (el: HTMLElement) => fromDom(norm(textOf(el)));
/** 欄に「打った文字」を書く(改行で終わる値は、補助の改行を足して書く。値は変わらない) */
const setValue = (el: HTMLElement, v: string) => {
  el.innerText = toDom(v);
};
/** 欄の先頭から、(node, offset) の位置までの文字数 */
function offsetIn(root: Node, node: Node, offset: number): number {
  let n = 0;
  const walk = (cur: Node): boolean => {
    if (cur === node) {
      if (cur.nodeType === 3) n += offset;
      else for (let i = 0; i < offset; i++) n += lengthOf(cur.childNodes[i]);
      return true;
    }
    if (cur.nodeType === 3) n += (cur as Text).data.length;
    else if (cur.nodeName === "BR") n += 1;
    else for (const c of cur.childNodes) if (walk(c)) return true;
    return false;
  };
  walk(root);
  return n;
}
/** 欄の先頭から n 文字目の位置(カーソルを置く場所) */
function locate(root: HTMLElement, n: number): { node: Node; offset: number } {
  let left = n;
  let hit: { node: Node; offset: number } | null = null;
  const walk = (cur: Node) => {
    if (hit) return;
    if (cur.nodeType === 3) {
      const len = (cur as Text).data.length;
      if (left <= len) hit = { node: cur, offset: left };
      else left -= len;
    } else if (cur.nodeName === "BR") {
      if (left === 0) hit = { node: cur.parentNode!, offset: [...cur.parentNode!.childNodes].indexOf(cur as ChildNode) };
      else left -= 1;
    } else for (const c of cur.childNodes) walk(c);
  };
  walk(root);
  return hit ?? { node: root, offset: root.childNodes.length };
}

/** 本物の欄(DOM)を、editable-core の欄として扱うつなぎ */
function domAdapter(el: HTMLElement): Adapter {
  return {
    read: () => typedOf(el),
    selection: () => {
      const sel = window.getSelection();
      if (!sel || !sel.rangeCount || !sel.anchorNode || !sel.focusNode || !el.contains(sel.anchorNode) || !el.contains(sel.focusNode)) return null;
      const a = offsetIn(el, sel.anchorNode, sel.anchorOffset);
      const f = offsetIn(el, sel.focusNode, sel.focusOffset);
      return { start: Math.min(a, f), end: Math.max(a, f) };
    },
    write: (text, caret) => {
      setValue(el, text);
      const { node, offset } = locate(el, caret);
      const r = document.createRange();
      r.setStart(node, offset);
      r.collapse(true);
      const sel = window.getSelection();
      sel?.removeAllRanges();
      sel?.addRange(r);
    },
    insert: (text) => {
      document.execCommand("insertText", false, text);
    },
  };
}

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
    if (el && typedOf(el) !== value) setValue(el, value);
  }, [value]);

  // 入力の直前の状態・変換中かどうかは、この欄ごとに持つ(描き直しても消えない)
  const maxRef = useRef(maxLength);
  const coreRef = useRef<ReturnType<typeof createEditable> | null>(null);
  useLayoutEffect(() => {
    maxRef.current = maxLength;
  }, [maxLength]);
  // ブラウザ本来の beforeinput(どの入力か・変換中かが分かる)。React の onBeforeInput は別物(inputType が無い)なので使わない
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const dom = domAdapter(el);
    const core = createEditable(dom, () => maxRef.current);
    coreRef.current = core;
    const h = (e: Event) => core.beforeInput(e as InputEvent);
    el.addEventListener("beforeinput", h);
    return () => el.removeEventListener("beforeinput", h);
  }, []);

  /** いまの欄の中身を、保存する値にする(上限・改行の扱いをそろえる) */
  const emit = (el: HTMLElement) => {
    let v = typedOf(el); // 打った文字(ブラウザが末尾に足す補助の改行は含めない。打った改行は、末尾でも残す)
    if (!multiline) v = v.replace(/\n+/g, " ");
    // すべて消したとき、ブラウザが残す <br> も消す(空の案内を出すため)
    if (v === "") {
      el.innerHTML = "";
      v = "";
    }
    // ここで切るのは最後の安全策(通常は core が入力の時点で止めている)
    onChange(clampText(v, maxRef.current));
  };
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
      onCompositionStart={() => coreRef.current?.compositionStart()}
      // 日本語入力は、確定するまで文字数を数えない(途中で切ると変換が壊れる)。確定した時点で、入る分だけ残す
      onCompositionEnd={(e: React.CompositionEvent<HTMLElement>) => {
        coreRef.current?.compositionEnd();
        emit(e.currentTarget);
      }}
      onInput={(e: React.FormEvent<HTMLElement>) => {
        if (coreRef.current?.input(e.nativeEvent as InputEvent) === null) return;
        emit(e.currentTarget);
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
        coreRef.current?.paste(t); // 入る分だけ入れる(貼ったあとの画面と保存される値を同じにする)
      }}
      onDrop={(e: React.DragEvent<HTMLElement>) => e.preventDefault()}
    />
  );
}
