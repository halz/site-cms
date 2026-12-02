"use client";

import { useActionState } from "react";
import { KeepForm } from "@/components/keep-form";
import { FormError } from "@/components/page-header";
import { SubmitButton } from "@/components/submit-button";
import { saveKarte, type FormState } from "../actions";

type Karte = { treatment: string | null; recipe: string | null; memo: string | null };

export function KarteForm({ reservationId, karte }: { reservationId: number; karte: Karte | null }) {
  const [state, action] = useActionState<FormState, FormData>(saveKarte.bind(null, reservationId), null);
  return (
    <KeepForm action={action} className="space-y-3">
      <div>
        <label className="label" htmlFor="treatment">施術内容</label>
        <textarea id="treatment" name="treatment" rows={2} className="field" defaultValue={karte?.treatment ?? ""} placeholder="例: 全体-3cm、顔まわりレイヤー" />
      </div>
      <div>
        <label className="label" htmlFor="recipe">薬剤・レシピ</label>
        <textarea id="recipe" name="recipe" rows={2} className="field" defaultValue={karte?.recipe ?? ""} placeholder="例: 8Lv アッシュ 6%:3% 1:1 放置20分" />
      </div>
      <div>
        <label className="label" htmlFor="memo">メモ（会話・次回提案など）</label>
        <textarea id="memo" name="memo" rows={2} className="field" defaultValue={karte?.memo ?? ""} />
      </div>
      <FormError message={state?.error} />
      {state && !state.error && <p className="text-sm text-success">保存しました</p>}
      <SubmitButton className="btn-secondary w-full sm:ml-auto sm:flex sm:w-fit sm:px-5">カルテを保存</SubmitButton>
    </KeepForm>
  );
}
