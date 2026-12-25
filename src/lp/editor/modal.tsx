"use client";

import { type ReactNode, type RefObject, useEffect, useRef } from "react";

/** フォーカスの輪(0.2 の共通の規則) */
export const FOCUS_RING = "focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-ring focus-visible:outline-solid";

/**
 * <dialog> を showModal() で開く入れ物(フォーカスの閉じ込めと、後ろを操作できなくすることはブラウザ任せ)。
 * Esc・閉じるは onClose を呼ぶ(開いたままにするかどうかは呼び出し側が決める)。閉じたら、開いた部品へフォーカスを戻す。
 * position: fixed は使わない(<dialog> は最上位の層に出るので、LpRoot の固定の基準にも影響されない)
 */
export function Modal({
  label,
  onClose,
  className = "",
  backdropClose = false,
  returnFocusRef,
  children,
}: {
  /** 画面の読み上げ用の名前 */
  label: string;
  onClose: () => void;
  className?: string;
  /** 背景を押したら閉じる(入力のあるダイアログでは false) */
  backdropClose?: boolean;
  returnFocusRef?: RefObject<HTMLElement | null>;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (!d.open) d.showModal();
    // 最初にフォーカスを入れる場所(data-autofocus)。無ければ、ブラウザが最初の操作部品に入れる
    d.querySelector<HTMLElement>("[data-autofocus]")?.focus();
    return () => {
      if (d.open) d.close();
      // 閉じる時点の(いちばん新しい)戻り先を読む
      // eslint-disable-next-line react-hooks/exhaustive-deps
      const back = returnFocusRef?.current ?? opener;
      if (back?.isConnected) back.focus();
    };
    // 開く・閉じるのときだけ実行する
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={label}
      role="dialog"
      aria-modal="true"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (backdropClose && e.target === e.currentTarget) onClose();
      }}
      className={`m-auto max-h-none max-w-none border-0 bg-card p-0 text-foreground shadow-overlay backdrop:bg-[var(--overlay)] ${className}`}
    >
      {children}
    </dialog>
  );
}
