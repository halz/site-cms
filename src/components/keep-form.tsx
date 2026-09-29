"use client";

import { createContext, useContext, useTransition } from "react";

const PendingContext = createContext(false);

export function useKeepFormPending() {
  return useContext(PendingContext);
}

/**
 * React 19 の <form action> は送信後に入力を初期値へリセットする。
 * エラー時に入力内容が消えないよう、onSubmit から action を呼ぶフォーム。
 */
export function KeepForm({
  action,
  children,
  ...rest
}: Omit<React.FormHTMLAttributes<HTMLFormElement>, "action" | "onSubmit"> & {
  action: (fd: FormData) => void;
}) {
  const [pending, start] = useTransition();
  return (
    <PendingContext value={pending}>
      <form
        {...rest}
        onSubmit={(e) => {
          e.preventDefault();
          const fd = new FormData(e.currentTarget);
          start(() => action(fd));
        }}
      >
        {children}
      </form>
    </PendingContext>
  );
}
