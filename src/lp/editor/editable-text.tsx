"use client";

import { useEffect, useLayoutEffect, useRef } from "react";
import { clampText } from "@/lp/core/edit";
import { withEyebrowJa } from "@/lp/core/eyebrow-ja";
import { formatOf, normalizeRich, rawIndexOfVisible, richChars, type RichEdit, toggleBold } from "@/lp/core/rich";
import { domOffset, domPosition, domText } from "./dom-text";
import { type Adapter, createEditable, fromDom, toDom } from "./editable-core";
import { caretAt, renderRichDom } from "./rich-dom";

// LP の文章を、表示されている場所でそのまま書き換える欄(contentEditable)。
// 中身は React に描かせず、値が外から変わったとき(元に戻す・サイドバーでの入力)だけ書き換える。
// 打っている最中に React が描き直すと、カーソルが先頭に飛んでしまうため。
// 上限に達したときの「止め方」は editable-core.ts(入力した位置の前後の文字は消さない)。ここは、その本物の欄(DOM)とのつなぎ。
//
// 受け入れる欄の中身(DOM)の形は dom-text.ts を見る。欄の中身をこちらから書き換えるときは、ブラウザの編集(execCommand)で置き換える
// (innerText を丸ごと書き換えると、ブラウザの「元に戻す」の履歴が消える)。丸ごと書き換えるのは、外から値が変わったときだけ。
//
// 太字とリンク(rich = def.ts の rich に当たる欄。デザイン仕様 3.6.4 の段階 1):
//   フォーカスの間は、保存値の記号(**太字** と [文字](行き先))をそのまま見せて編集する(見た目と保存値が 1 対 1 なので、位置・上限の処理は変わらない)。
//   フォーカスを外すと、壊れた記号をそろえて(normalizeRich)、見た目どおり(太字・リンク)に描き直す。押して入るときは、押した場所の記号の位置にカーソルを置く。
//   選んだ文字への B・リンクは rich-toolbar.tsx が、ここの richFields から欄の操作(apply)を借りて行う

/** 欄の中の「打った文字」(読み取りの形は dom-text.ts。末尾にブラウザが足す補助の改行は含めない。対応は editable-core の fromDom / toDom) */
const typedOf = (el: HTMLElement) => fromDom(domText(el));
/** 欄に「打った文字」を書く(改行で終わる値は、補助の改行を足して書く。値は変わらない) */
const setValue = (el: HTMLElement, v: string) => {
  el.innerText = toDom(v);
};

/** 打った文字の [start, end) を選ぶ(欄の中) */
function selectRange(el: HTMLElement, start: number, end: number) {
  const a = domPosition(el, start) as { node: Node; offset: number };
  const b = start === end ? a : (domPosition(el, end) as { node: Node; offset: number });
  const r = document.createRange();
  r.setStart(a.node, a.offset);
  r.setEnd(b.node, b.offset);
  const sel = window.getSelection();
  sel?.removeAllRanges();
  sel?.addRange(r);
}

/** 本物の欄(DOM)を、editable-core の欄として扱うつなぎ */
function domAdapter(el: HTMLElement): Adapter {
  return {
    read: () => typedOf(el),
    selection: () => {
      const sel = window.getSelection();
      if (!sel || !sel.rangeCount || !sel.anchorNode || !sel.focusNode || !el.contains(sel.anchorNode) || !el.contains(sel.focusNode)) return null;
      const a = domOffset(el, sel.anchorNode, sel.anchorOffset);
      const f = domOffset(el, sel.focusNode, sel.focusOffset);
      return { start: Math.min(a, f), end: Math.max(a, f) };
    },
    replace: (from, to, insert, caret) => {
      selectRange(el, from, to);
      // ブラウザの編集で置き換える(元に戻すの履歴に残る)。空に置き換えるときは削除
      if (insert) document.execCommand("insertText", false, insert);
      else if (from < to) document.execCommand("delete");
      selectRange(el, caret, caret);
    },
    insert: (text) => {
      document.execCommand("insertText", false, text);
    },
    history: (dir) => {
      document.execCommand(dir);
    },
  };
}

/** 太字・リンクの道具(rich-toolbar.tsx)が、欄を操作するための手 */
export type RichHandle = {
  el: HTMLElement;
  /** いまの保存値 */
  text(): string;
  /** いまの選択範囲(打った文字の位置)。欄の中に無ければ null */
  selection(): { start: number; end: number } | null;
  /** 上限(なしは null) */
  max(): number | null;
  /**
   * 記号を変える。欄にフォーカスを戻し(range があればその範囲を選び)、edit が返した値で、ブラウザの編集として置き換える
   * (元に戻すの履歴に 1 手として残る)。ok = 変えた / none = 変えるものが無い / limit = 記号を足すと上限を超える(変えない)
   */
  apply(edit: (value: string, start: number, end: number) => RichEdit | null, range?: { start: number; end: number }): "ok" | "none" | "limit";
  /** フォーカスを戻して、範囲を選ぶ */
  focusRange(start: number, end: number): void;
  /** フォーカスが無いまま記号の形で残っているとき(リンクの入力欄から戻らないとき)、見た目の形に戻す */
  finalize(): void;
};
export const richFields = new WeakMap<HTMLElement, RichHandle>();
/** 文字数の上限で、太字・リンクの記号の出し入れができなかったときの案内(足すとき・外すときで、起きたことが違う)。外すときは、範囲の真ん中を外すと記号が増えて上限を超える */
export const LIMIT_MESSAGE = {
  addBold: "文字数の上限のため、太字の記号を足せません。文章を少し短くしてください",
  removeBold: "文字数の上限のため、太字を外せません（外すと記号が増えます）。文章を少し短くしてください",
  addLink: "文字数の上限のため、リンクの記号を足せません。文章を少し短くしてください",
  removeLink: "文字数の上限のため、リンクを外せません（外すと記号が増えます）。文章を少し短くしてください",
} as const;

/** ⌘/Ctrl + K(リンク)を押した欄から、道具へ知らせる */
export const RICH_LINK_EVENT = "lp-rich-link";
/** 道具・ポップオーバー(フォーカスが欄から移っても、記号の形のまま残す対象)の目印 */
export const RICH_UI_ATTR = "data-lp-rich-ui";

export function EditableText({
  value,
  as,
  className = "",
  placeholder,
  multiline,
  lineJoin = " ",
  maxLength = null,
  rich = false,
  onChange,
  onFocus,
  onNotice,
  pageLinks,
}: {
  value: string;
  as: "h1" | "h2" | "p" | "span";
  className?: string;
  placeholder: string;
  multiline: boolean;
  /** 1 行の欄に改行が入ったとき、改行をこれに置き換える(ふつうは空白。地名の欄は区切りの「、」) */
  lineJoin?: string;
  /** 入れられる最大の文字数(保存するときに切られる長さ)。打つ・貼る・日本語入力の確定のどれでも、ここで止める */
  maxLength?: number | null;
  /** 太字・リンクを使える欄(複数行の文章の欄) */
  rich?: boolean;
  /** kind = "fmt": 太字・リンクを付けた・外した変更(文字を打つ変更とは別の 1 手として履歴に残す) */
  onChange: (v: string, kind?: "fmt") => void;
  onFocus?: () => void;
  /** 道具で操作できなかったときの知らせ */
  onNotice?: (msg: string) => void;
  /** このサイトのページへのリンク(page:<ID>)の行き先。見た目どおりに描くときだけ使う(保存値は変えない) */
  pageLinks?: Readonly<Record<number, string>>;
}) {
  const ref = useRef<HTMLElement>(null);
  const linksRef = useRef(pageLinks);
  const valueRef = useRef(value);
  const focusedRef = useRef(false);
  /** いま欄に出ているのが、記号の形(raw)か、見た目どおりの描き直し(rendered)か */
  const modeRef = useRef<"raw" | "rendered">("raw");
  /** 欄に出している保存値(描き直したときの値) */
  const shownRef = useRef<string | null>(null);
  /** フォーカスが入ったとき、記号の形に戻したあとで置くカーソル(押した場所) */
  const pendingSel = useRef<{ start: number; end: number } | null>(null);
  const fmtRef = useRef(false);
  const onChangeRef = useRef(onChange);
  const onNoticeRef = useRef(onNotice);
  useLayoutEffect(() => {
    onChangeRef.current = onChange;
    onNoticeRef.current = onNotice;
    linksRef.current = pageLinks;
  });

  /**
   * フォーカスが無いときの見せ方: 記号があれば見た目どおりに描き、無ければ文字のまま。
   * 「記号がある」は、太字・リンクのノードができるかではなく、記号の形(richChars の markup)で見る: 装飾を外したあとの文字として書いた記号の形を守る「[字](#)」のように、
   * 装飾にならない記号があっても、保存値のままではなく、見える文字で描く(公開ページと同じ)
   */
  const showFor = (el: HTMLElement, v: string) => {
    shownRef.current = v;
    if (rich && richChars(v).markup) {
      renderRichDom(el, v, linksRef.current);
      modeRef.current = "rendered";
    } else {
      if (typedOf(el) !== v || modeRef.current === "rendered") setValue(el, v);
      modeRef.current = "raw";
    }
  };

  useLayoutEffect(() => {
    valueRef.current = value;
    const el = ref.current;
    if (!el) return;
    if (!rich) {
      if (typedOf(el) !== value) setValue(el, value);
      return;
    }
    if (focusedRef.current) {
      // 入力中は記号の形のまま。外から値が変わったとき(元に戻す・サイドバー)だけ書き換える
      if (typedOf(el) !== value) setValue(el, value);
      shownRef.current = value;
      return;
    }
    if (shownRef.current !== value || (modeRef.current === "raw" && typedOf(el) !== value)) showFor(el, value);
  }, [value, rich]); // eslint-disable-line react-hooks/exhaustive-deps -- showFor は ref だけを使う

  // 入力の直前の状態・変換中かどうかは、この欄ごとに持つ(描き直しても消えない)
  const maxRef = useRef(maxLength);
  const coreRef = useRef<ReturnType<typeof createEditable> | null>(null);
  useLayoutEffect(() => {
    maxRef.current = maxLength;
  }, [maxLength]);

  /** 見た目どおりに描いていたなら、記号の形に戻す(フォーカスが入るとき) */
  const toRaw = (el: HTMLElement) => {
    if (modeRef.current !== "rendered") return;
    setValue(el, valueRef.current);
    modeRef.current = "raw";
  };
  /** 入力が終わったとき: 壊れた記号をそろえて、見た目どおりに描き直す */
  const finalize = () => {
    const el = ref.current;
    if (!el || !rich || focusedRef.current) return;
    const v = typedOf(el);
    const n = normalizeRich(v);
    const out = clampText(n, maxRef.current);
    if (out !== v) {
      onChangeRef.current(out);
      valueRef.current = out;
    }
    showFor(el, out);
  };

  // ブラウザ本来の beforeinput(どの入力か・変換中かが分かる)。React の onBeforeInput は別物(inputType が無い)なので使わない
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const dom = domAdapter(el);
    const core = createEditable(dom, () => maxRef.current);
    coreRef.current = core;
    const h = (e: Event) => {
      const ev = e as InputEvent;
      // ブラウザ標準の書式(太字・斜体・下線など)は入れない。太字・リンクは、記号で(道具・⌘B・⌘K)
      if (ev.inputType.startsWith("format")) {
        e.preventDefault();
        return;
      }
      core.beforeInput(ev);
    };
    el.addEventListener("beforeinput", h);
    const onFocusIn = () => {
      focusedRef.current = true;
      if (!rich) return;
      toRaw(el);
      const p = pendingSel.current;
      pendingSel.current = null;
      // 押して入ったときは押した場所、キーボードで入ったときは先頭(ブラウザの普通の動き)
      selectRange(el, p?.start ?? 0, p?.end ?? 0);
    };
    const onFocusOut = (e: FocusEvent) => {
      focusedRef.current = false;
      if (!rich) return;
      // 道具・リンクの入力欄へ移ったときは、記号の形のまま残す(選んだ範囲を使うため)。戻ってこなければ、道具が finalize を呼ぶ
      const to = e.relatedTarget as Element | null;
      if (to?.closest?.(`[${RICH_UI_ATTR}]`)) return;
      finalize();
    };
    el.addEventListener("focus", onFocusIn);
    el.addEventListener("blur", onFocusOut);
    // 太字・リンクの道具が操作するための手
    if (rich) {
      const handle: RichHandle = {
        el,
        text: () => (modeRef.current === "rendered" ? valueRef.current : typedOf(el)),
        selection: () => dom.selection(),
        max: () => maxRef.current,
        focusRange(start, end) {
          if (document.activeElement !== el) {
            pendingSel.current = { start, end };
            el.focus({ preventScroll: true });
          } else selectRange(el, start, end);
        },
        apply(edit, range) {
          if (document.activeElement !== el || modeRef.current !== "raw") {
            pendingSel.current = range ?? null;
            el.focus({ preventScroll: true });
          } else if (range) selectRange(el, range.start, range.end);
          const cur = typedOf(el);
          const s = dom.selection() ?? range;
          if (!s) return "none";
          const r = edit(cur, s.start, s.end);
          if (!r || r.value === cur) return "none";
          const max = maxRef.current;
          if (max !== null && r.value.length > max) return "limit";
          // 変わった真ん中だけを、ブラウザの編集で置き換える(元に戻すに残り、カーソル・スクロールも保たれる)
          let p = 0;
          while (p < cur.length && p < r.value.length && cur[p] === r.value[p]) p++;
          let q = 0;
          while (q < cur.length - p && q < r.value.length - p && cur[cur.length - 1 - q] === r.value[r.value.length - 1 - q]) q++;
          fmtRef.current = true;
          dom.replace(p, cur.length - q, r.value.slice(p, r.value.length - q), r.value.length - q);
          fmtRef.current = false;
          selectRange(el, r.start, r.end);
          return "ok";
        },
        finalize,
      };
      richFields.set(el, handle);
    }
    return () => {
      el.removeEventListener("beforeinput", h);
      el.removeEventListener("focus", onFocusIn);
      el.removeEventListener("blur", onFocusOut);
      richFields.delete(el);
    };
  }, [rich]); // eslint-disable-line react-hooks/exhaustive-deps -- 中で使うものは ref だけ

  /** いまの欄の中身を、保存する値にする(上限・改行の扱いをそろえる) */
  const emit = (el: HTMLElement) => {
    let v = typedOf(el); // 打った文字(ブラウザが末尾に足す補助の改行は含めない。打った改行は、末尾でも残す)
    if (!multiline) v = v.replace(/\n+/g, lineJoin);
    // すべて消したとき、ブラウザが残す <br> も消す(空の案内を出すため)
    if (v === "") {
      el.innerHTML = "";
      v = "";
    }
    // ここで切るのは最後の安全策(通常は core が入力の時点で止めている)
    const out = clampText(v, maxRef.current);
    valueRef.current = out;
    shownRef.current = out;
    onChange(out, fmtRef.current ? "fmt" : undefined);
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
      aria-keyshortcuts={rich ? "Control+B Meta+B Control+K Meta+K" : undefined}
      data-placeholder={placeholder}
      data-lp-rich={rich ? "" : undefined}
      onFocus={onFocus}
      // 枠は紺(LP の中では --primary が公開ページの色なので --ab-mark を使う)。白い影は、地が暗い所でも枠が見えるための細い線(空の必須欄は、書いている間は縁なし)
      className={`${withEyebrowJa(className, value)} cursor-text rounded-[3px] whitespace-pre-wrap outline-offset-2 empty:inline-block empty:min-w-[6em] empty:before:opacity-40 empty:before:content-[attr(data-placeholder)] hover:outline-1 hover:outline-(--ab-mark)/60 hover:outline-dashed [&:not(.lp-need-mark)]:hover:shadow-[0_0_0_2px_rgb(255_255_255/0.9)] focus:outline-2 focus:outline-(--ab-mark) focus:outline-solid [&:not(.lp-need-mark)]:focus:shadow-[0_0_0_2px_rgb(255_255_255/0.9)]`}
      // 見た目どおりに描いているとき: 押した場所に当たる記号の位置へカーソルを置いて、記号の形に戻す
      onMouseDown={(e: React.MouseEvent<HTMLElement>) => {
        const el = e.currentTarget;
        if (!rich || modeRef.current !== "rendered" || e.button !== 0) return;
        const at = caretAt(e.clientX, e.clientY);
        const visible = at && el.contains(at.node) ? domOffset(el, at.node, at.offset) : null;
        const raw = visible === null ? valueRef.current.length : rawIndexOfVisible(valueRef.current, visible);
        e.preventDefault();
        pendingSel.current = { start: raw, end: raw };
        el.focus({ preventScroll: true });
      }}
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
        // 太字(⌘/Ctrl + B)・リンク(⌘/Ctrl + K)。この欄でだけ効かせる(対象でない欄では、ブラウザ標準の書式を入れない)
        if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && !e.nativeEvent.isComposing && (e.key === "b" || e.key === "k" || e.key === "B" || e.key === "K")) {
          e.preventDefault();
          if (!rich) return;
          const el = e.currentTarget;
          if (e.key.toLowerCase() === "b") {
            const h = richFields.get(el);
            const sel = h?.selection();
            const removing = h && sel && sel.start !== sel.end ? formatOf(h.text(), sel.start, sel.end).bold : false;
            if (h?.apply(toggleBold) === "limit") onNoticeRef.current?.(removing ? LIMIT_MESSAGE.removeBold : LIMIT_MESSAGE.addBold);
          } else el.dispatchEvent(new CustomEvent(RICH_LINK_EVENT, { bubbles: true }));
        }
      }}
      // 貼り付けは文字だけ(書式や画像を持ち込まない)
      onPaste={(e: React.ClipboardEvent<HTMLElement>) => {
        e.preventDefault();
        let t = e.clipboardData.getData("text/plain");
        if (!multiline) {
          // 区切りが空白以外(地名の「、」)のときは、前後の改行は落とし、続く改行・区切りは 1 つにまとめる
          t = lineJoin === " " ? t.replace(/\s*\n\s*/g, " ") : t.replace(/^\s+|\s+$/g, "").replace(/(?:\s*\n\s*)+/g, lineJoin);
        }
        coreRef.current?.paste(t); // 入る分だけ入れる(貼ったあとの画面と保存される値を同じにする)
      }}
      onDrop={(e: React.DragEvent<HTMLElement>) => e.preventDefault()}
    />
  );
}
