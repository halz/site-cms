"use client";

import Link from "next/link";
import { useActionState, useRef, useState } from "react";
import { FormError } from "@/components/page-header";
import { MAX_TEXT_ANSWER, type Question } from "@/lib/domain/booking-form";
import { MAX_PHOTOS_AT_BOOKING } from "@/lib/domain/reservation-photo";
import { PhotoInput } from "../photo-input";
import { submitBooking, type BookState } from "../actions";
import { useLiff } from "../liff-provider";

type Profile = { name: string; kana: string; phone: string; birthday: string };

/** お客様情報・アンケート・ご要望 → 確認画面 → 送信 */
export function BookingForm({
  hidden,
  profile,
  policy,
  summary,
  backHref,
  today,
  photosEnabled,
  questions,
}: {
  hidden: { menuIds: string; date: string; start: string };
  profile: Profile;
  policy: string;
  summary: React.ReactNode;
  backHref: string;
  today: string;
  photosEnabled: boolean;
  questions: Question[]; // このお客様に出す事前アンケート(設定で編集)
}) {
  const [state, action, pending] = useActionState<BookState, FormData>(submitBooking, null);
  const { inClient } = useLiff();
  const [confirming, setConfirming] = useState(false);
  const [review, setReview] = useState<{ label: string; value: string }[]>([]);
  const formRef = useRef<HTMLFormElement>(null);

  const [missing, setMissing] = useState<string | null>(null);

  const toConfirm = () => {
    const form = formRef.current!;
    if (!form.reportValidity()) return;
    const fd = new FormData(form);
    const v = (k: string) => String(fd.get(k) ?? "").trim();
    const list = (k: string) => fd.getAll(k).map(String).join("・");
    // 複数選択の必須はブラウザの required では効かないので、ここで確認する
    const unanswered = questions.find((q) => q.required && (q.type === "multi" ? fd.getAll(`q_${q.id}`).length === 0 : !v(`q_${q.id}`)));
    if (unanswered) {
      setMissing(`「${unanswered.label}」にお答えください`);
      form.querySelector<HTMLElement>(`[data-question="${unanswered.id}"]`)?.scrollIntoView({ block: "center" });
      return;
    }
    setMissing(null);
    const photos = fd.getAll("photos").filter((f) => f instanceof File && f.size > 0).length;
    setReview(
      [
        { label: "お名前", value: v("name") },
        { label: "フリガナ", value: v("kana") },
        { label: "電話番号", value: v("phone") },
        { label: "生年月日", value: v("birthday").replace(/-/g, "/") },
        ...questions.map((q) => ({ label: q.label, value: q.type === "multi" ? list(`q_${q.id}`) : v(`q_${q.id}`) })),
        { label: "ご要望・ご相談", value: v("request") },
        { label: "参考画像", value: photos ? `${photos} 枚` : "" },
      ].filter((r) => r.value),
    );
    setConfirming(true);
    window.scrollTo({ top: 0 });
  };

  return (
    <form ref={formRef} action={action} className="space-y-5">
      {Object.entries(hidden).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      {/* LINE の中(LIFF)から開いているときは、送信後にお客様側から予約番号を自動で送る */}
      {inClient && <input type="hidden" name="liff" value="1" />}

      {/* 入力(確認中は隠すだけにして、入力値を保ったまま送る) */}
      <div className={confirming ? "hidden" : "space-y-5"}>
        <section className="card space-y-3">
          <h2 className="text-[15px] font-medium">お客様情報</h2>
          <Field label="お名前" required>
            <input name="name" className="field" defaultValue={profile.name} autoComplete="name" placeholder="山田 花子" required maxLength={50} />
          </Field>
          <Field label="フリガナ">
            <input name="kana" className="field" defaultValue={profile.kana} placeholder="ヤマダ ハナコ" maxLength={50} />
          </Field>
          <Field label="電話番号" required hint="当日の遅れなどのご連絡に使います">
            <input name="phone" type="tel" inputMode="tel" className="field" defaultValue={profile.phone} autoComplete="tel" placeholder="090-1234-5678" required />
          </Field>
          <Field label="生年月日" required hint="お誕生月のご案内に使います">
            <input name="birthday" type="date" className="field" defaultValue={profile.birthday} autoComplete="bday" min="1900-01-01" max={today} required />
          </Field>
        </section>

        <section className="card space-y-4">
          <h2 className="text-[15px] font-medium">事前アンケート</h2>
          {questions.map((q) =>
            q.type === "text" ? (
              <div key={q.id} data-question={q.id}>
                <Field label={q.label} required={q.required} hint={q.hint || undefined}>
                  <textarea name={`q_${q.id}`} rows={3} maxLength={MAX_TEXT_ANSWER} className="field" required={q.required} />
                </Field>
              </div>
            ) : (
              <Choices key={q.id} id={q.id} label={q.label} name={`q_${q.id}`} type={q.type === "single" ? "radio" : "checkbox"} options={q.options} required={q.required} hint={q.hint} />
            ),
          )}
          <Field label="ご要望・ご相談" hint="なりたいイメージ、前回からの変更点、気になることなど">
            <textarea name="request" rows={4} maxLength={1000} className="field" placeholder="例: 前髪は眉上で、全体は軽くしたいです" />
          </Field>
        </section>

        {/* 参考画像: 事前アンケートの次のカード。アルバムから添付、またはその場でカメラ撮影(3 枚まで) */}
        {photosEnabled && (
          <section className="card space-y-3">
            <h2 className="text-[15px] font-medium">
              参考画像 <span className="text-[12px] font-normal text-subtle">任意・{MAX_PHOTOS_AT_BOOKING} 枚まで</span>
            </h2>
            <p className="text-[13px] leading-relaxed text-soft">なりたいイメージの写真や、今の髪の状態を添付してください。写真を選ぶか、その場でカメラで撮れます。送信後もマイページから追加できます。</p>
            <PhotoInput max={MAX_PHOTOS_AT_BOOKING} />
          </section>
        )}

        <section className="card space-y-3">
          <h2 className="text-[15px] font-medium">注意事項</h2>
          <p className="text-[13px] leading-relaxed whitespace-pre-line text-soft">{policy}</p>
          <label className="flex items-center gap-2 text-[14px]">
            <input type="checkbox" name="agree" required className="size-5 accent-[var(--accent)]" />
            注意事項に同意する
          </label>
        </section>

        <FormError message={missing ?? undefined} />
        <div className="flex gap-2">
          <Link href={backHref} className="btn-secondary h-11 flex-1 text-[14px]">
            戻る
          </Link>
          <button type="button" onClick={toConfirm} className="btn-primary h-11 flex-[2] text-[14px]">
            確認へ進む
          </button>
        </div>
      </div>

      {confirming && (
        <div className="space-y-4">
          <p className="eyebrow">内容の確認</p>
          {summary}
          <dl className="card divide-y divide-border py-1">
            {review.map((r) => (
              <div key={r.label} className="grid grid-cols-[7.5rem_1fr] gap-3 py-2.5 text-[14px]">
                <dt className="text-subtle">{r.label}</dt>
                <dd className="break-words whitespace-pre-line">{r.value}</dd>
              </div>
            ))}
          </dl>
          <p className="text-[13px] leading-relaxed text-soft">
            送信後、サロンで内容を確認して予約が確定します。確定・お断りはマイページでご確認いただけます。
          </p>
          <FormError message={state?.error} />
          <div className="flex gap-2">
            <button type="button" onClick={() => setConfirming(false)} className="btn-secondary h-11 flex-1 text-[14px]" disabled={pending}>
              修正する
            </button>
            <button className="btn-primary h-11 flex-[2] text-[14px]" disabled={pending}>
              {pending ? "送信中…" : "予約リクエストを送る"}
            </button>
          </div>
          {state?.slotTaken && (
            <Link href={backHref} className="btn-ghost w-full">
              別の時間を選ぶ
            </Link>
          )}
        </div>
      )}
    </form>
  );
}

function Field({ label, required, hint, children }: { label: string; required?: boolean; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="label">
        {label}
        {required && <span className="ml-1 text-danger">必須</span>}
      </span>
      {children}
      {hint && <span className="mt-1 block text-[12px] text-subtle">{hint}</span>}
    </label>
  );
}

function Choices({
  id,
  label,
  name,
  type,
  options,
  required,
  hint,
}: {
  id: string;
  label: string;
  name: string;
  type: "radio" | "checkbox";
  options: readonly string[];
  required?: boolean;
  hint?: string;
}) {
  return (
    <fieldset data-question={id}>
      <legend className="label">
        {label}
        {required && <span className="ml-1 text-danger">必須</span>}
      </legend>
      <div className="flex flex-wrap gap-1.5">
        {options.map((o) => (
          <label key={o} className="choice">
            {/* 単一選択の必須はブラウザに任せる(ラジオは 1 つに required があれば十分) */}
            <input type={type} name={name} value={o} className="sr-only" required={required && type === "radio"} />
            {o}
          </label>
        ))}
      </div>
      {hint && <span className="mt-1 block text-[12px] text-subtle">{hint}</span>}
    </fieldset>
  );
}
