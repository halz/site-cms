"use client";

import Link from "next/link";
import { useActionState, useRef, useState } from "react";
import { FormError } from "@/components/page-header";
import { CONCERNS, HAIR_LENGTHS, RECENT_TREATMENTS, SOURCES } from "@/lib/domain/booking-form";
import { MAX_PHOTOS_AT_BOOKING } from "@/lib/domain/reservation-photo";
import { PhotoInput } from "../photo-input";
import { submitBooking, type BookState } from "../actions";

type Profile = { name: string; kana: string; phone: string; birthday: string };

/** お客様情報・アンケート・ご要望 → 確認画面 → 送信 */
export function BookingForm({
  hidden,
  profile,
  firstVisit,
  policy,
  summary,
  backHref,
  today,
  photosEnabled,
}: {
  hidden: { menuIds: string; date: string; start: string };
  profile: Profile;
  firstVisit: boolean;
  policy: string;
  summary: React.ReactNode;
  backHref: string;
  today: string;
  photosEnabled: boolean;
}) {
  const [state, action, pending] = useActionState<BookState, FormData>(submitBooking, null);
  const [confirming, setConfirming] = useState(false);
  const [review, setReview] = useState<{ label: string; value: string }[]>([]);
  const formRef = useRef<HTMLFormElement>(null);

  const toConfirm = () => {
    const form = formRef.current!;
    if (!form.reportValidity()) return;
    const fd = new FormData(form);
    const v = (k: string) => String(fd.get(k) ?? "").trim();
    const list = (k: string) => fd.getAll(k).map(String).join("・");
    const photos = fd.getAll("photos").filter((f) => f instanceof File && f.size > 0).length;
    setReview(
      [
        { label: "お名前", value: v("name") },
        { label: "フリガナ", value: v("kana") },
        { label: "電話番号", value: v("phone") },
        { label: "生年月日", value: v("birthday").replace(/-/g, "/") },
        { label: "髪の長さ", value: v("hairLength") },
        { label: "3か月以内の施術", value: list("recentTreatments") || "なし" },
        { label: "気になること", value: list("concerns") },
        { label: "来店のきっかけ", value: v("source") },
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
          <Choices label="現在の髪の長さ" name="hairLength" type="radio" options={HAIR_LENGTHS} />
          <Choices label="3か月以内にした施術（あれば）" name="recentTreatments" type="checkbox" options={RECENT_TREATMENTS} />
          <Choices label="髪・頭皮で気になること（あれば）" name="concerns" type="checkbox" options={CONCERNS} />
          {firstVisit && <Choices label="ご来店のきっかけ" name="source" type="radio" options={SOURCES} />}
          <Field label="ご要望・ご相談" hint="なりたいイメージ、前回からの変更点、気になることなど">
            <textarea name="request" rows={4} maxLength={1000} className="field" placeholder="例: 前髪は眉上で、全体は軽くしたいです" />
          </Field>
          {photosEnabled && (
            <Field label={`参考画像（任意・${MAX_PHOTOS_AT_BOOKING} 枚まで）`} hint="なりたいイメージの写真など。送信後もマイページから追加できます">
              <PhotoInput max={MAX_PHOTOS_AT_BOOKING} />
            </Field>
          )}
        </section>

        <section className="card space-y-3">
          <h2 className="text-[15px] font-medium">注意事項</h2>
          <p className="text-[13px] leading-relaxed whitespace-pre-line text-soft">{policy}</p>
          <label className="flex items-center gap-2 text-[14px]">
            <input type="checkbox" name="agree" required className="size-5 accent-[var(--accent)]" />
            注意事項に同意する
          </label>
        </section>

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

function Choices({ label, name, type, options }: { label: string; name: string; type: "radio" | "checkbox"; options: readonly string[] }) {
  return (
    <fieldset>
      <legend className="label">{label}</legend>
      <div className="flex flex-wrap gap-1.5">
        {options.map((o) => (
          <label key={o} className="choice">
            <input type={type} name={name} value={o} className="sr-only" />
            {o}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
