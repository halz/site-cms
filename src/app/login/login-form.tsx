"use client";

import { useActionState } from "react";
import { FormError } from "@/components/page-header";
import { SubmitButton } from "@/components/submit-button";
import { login } from "./actions";

export function LoginForm({ next }: { next: string }) {
  const [error, action] = useActionState(login, null);
  return (
    <form action={action} className="card space-y-4">
      <input type="hidden" name="next" value={next} />
      <div>
        <label className="label" htmlFor="password">
          パスワード
        </label>
        <input id="password" name="password" type="password" className="field" autoComplete="current-password" required autoFocus />
      </div>
      <FormError message={error} />
      <SubmitButton className="btn-primary w-full" pendingText="確認中…">
        ログイン
      </SubmitButton>
    </form>
  );
}
