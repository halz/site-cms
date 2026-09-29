"use client";

import { useFormStatus } from "react-dom";
import { useKeepFormPending } from "./keep-form";

export function SubmitButton({
  children,
  className = "btn-primary",
  pendingText = "保存中…",
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { pendingText?: string }) {
  const status = useFormStatus();
  const keepPending = useKeepFormPending();
  const pending = status.pending || keepPending;
  return (
    <button type="submit" className={className} disabled={pending || rest.disabled} {...rest}>
      {pending ? pendingText : children}
    </button>
  );
}
