"use client";

import Link from "next/link";
import { useActionState, useEffect, useState } from "react";
import { lineIdUrl, parseLineId, parseSnsAccount, SNS_ACCOUNT_KINDS, SNS_LABEL, SNS_NAME_MAX, SNS_URL_MAX, type LpSns, type SnsAccountKind } from "@/lp/core/sns";
import { FormError, KeepForm, SubmitButton } from "@/lp/host/ui";
import { type LpSnsState, saveLpSns } from "./sns-actions";

export type LpSnsFormPage = { id: number; title: string; published: boolean };

const PLACEHOLDER: Record<SnsAccountKind, string> = {
  x: "例: @sample_shop",
  youtube: "例: @sample_shop",
  tiktok: "例: @sample_shop",
  facebook: "例: @sample.shop（ページの URL でも可）",
  threads: "例: @sample_shop",
};

/** 注意・理由の 1 行(色だけに頼らず、記号と文字で伝える。赤は使わない) */
function Reason({ id, children }: { id?: string; children: React.ReactNode }) {
  return (
    <p id={id} className="mt-1.5 flex items-start gap-1.5 text-[12px] leading-relaxed text-[var(--tag-amber-text)]">
      <span aria-hidden>△</span>
      <span>{children}</span>
    </p>
  );
}

/** 入力の下に出す、読み取った行き先と「開いて確かめる」(押したときだけ新しいタブで開く。画面は外へ通信しない) */
function Converted({ id, url }: { id: string; url: string }) {
  return (
    <div id={id} className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] leading-relaxed text-soft" data-sns-converted>
      <span className="min-w-0 break-all">
        行き先: <span className="font-mono">{url}</span>
      </span>
      <a href={url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center text-[13px] text-foreground underline underline-offset-2">
        開いて確かめる ↗<span className="sr-only">（新しいタブで開きます）</span>
      </a>
    </div>
  );
}

function AccountField({ kind, value, onChange, serverReason, first }: { kind: SnsAccountKind; value: string; onChange: (v: string) => void; serverReason?: string; first?: boolean }) {
  const id = first ? "sns-x" : `sns-${kind}`;
  const r = parseSnsAccount(kind, value);
  const reason = !r.ok ? r.reason : serverReason;
  const url = r.ok ? r.url : null;
  return (
    <div data-sns-field={kind}>
      <label className="label" htmlFor={id}>
        {SNS_LABEL[kind]}
      </label>
      <input
        id={id}
        name={kind}
        className="field touch:min-h-11"
        value={value}
        maxLength={SNS_URL_MAX}
        placeholder={PLACEHOLDER[kind]}
        autoComplete="off"
        spellCheck={false}
        aria-invalid={reason ? true : undefined}
        aria-describedby={`${id}-info`}
        onChange={(e) => onChange(e.target.value)}
      />
      <div id={`${id}-info`}>
        {reason ? <Reason>{reason}</Reason> : url ? <Converted id={`${id}-url`} url={url} /> : null}
      </div>
    </div>
  );
}

/** スイッチ(状態は「オン / オフ」の文字でも示す。押せる範囲は高さ 44px 以上) */
function Switch({ name, label, help, checked, onChange }: { name: string; label: string; help: string; checked: boolean; onChange: (v: boolean) => void }) {
  const id = `sns-${name}`;
  return (
    <div className="flex items-start gap-3" data-switch={name}>
      <div className="min-w-0 flex-1">
        <p id={`${id}-label`} className="text-[14px] font-medium">
          {label}
        </p>
        <p id={`${id}-help`} className="mt-1 text-[12px] leading-relaxed text-soft">
          {help}
        </p>
      </div>
      <input type="hidden" name={name} value={checked ? "on" : "off"} />
      <button
        id={`${id}-switch`}
        type="button"
        role="switch"
        aria-checked={checked}
        aria-labelledby={`${id}-label`}
        aria-describedby={`${id}-help`}
        onClick={() => onChange(!checked)}
        className="flex min-h-11 min-w-[6rem] shrink-0 items-center gap-2 rounded-full px-1 text-[13px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      >
        <span aria-hidden className={`relative inline-block h-[26px] w-11 shrink-0 rounded-full transition-colors ${checked ? "bg-primary" : "bg-soft"}`}>
          <span className={`absolute top-[3px] size-5 rounded-full bg-white shadow transition-[left] ${checked ? "left-[21px]" : "left-[3px]"}`} />
        </span>
        <span className="min-w-7 whitespace-nowrap text-foreground">{checked ? "オン" : "オフ"}</span>
      </button>
    </div>
  );
}

/** LINE の QR 画像(任意)。選んだ画像は、保存する前でも小さく見せる(この端末の中だけ。外へは送らない) */
function LineQrField({ current, reason }: { current: string | null; reason?: string }) {
  const [preview, setPreview] = useState<string | null>(null);
  const [removed, setRemoved] = useState(false);
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview);
    },
    [preview],
  );
  const shown = preview ?? (removed ? null : current);
  return (
    <div>
      <label className="label" htmlFor="sns-lineQr">
        LINE の QR コードの画像（任意）
      </label>
      <p id="sns-lineQr-help" className="mb-2 text-[12px] leading-relaxed text-soft">
        パソコンの画面で見ている人が、スマホで読み取って友だち追加できます。LINE の「友だち追加」の画面から保存した画像を選んでください。
      </p>
      {shown ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={shown} alt="LINE の QR コードの見え方" className="mb-2 size-28 rounded-lg border border-line-strong bg-white object-contain" data-line-qr-preview />
      ) : null}
      <input
        id="sns-lineQr"
        name="lineQr"
        type="file"
        accept="image/jpeg,image/png,image/webp"
        aria-describedby="sns-lineQr-help"
        className="field touch:min-h-11"
        onChange={(e) => {
          const f = e.target.files?.[0];
          setPreview(f ? URL.createObjectURL(f) : null);
          if (f) setRemoved(false);
        }}
      />
      <p className="mt-1.5 text-[12px] text-soft">JPEG・PNG・WebP。2MB までです。</p>
      {reason ? <Reason>{reason}</Reason> : null}
      <input type="hidden" name="removeLineQr" value={removed ? "1" : "0"} />
      {shown ? (
        <button
          type="button"
          className="btn-secondary mt-2 min-h-11"
          onClick={() => {
            setPreview(null);
            setRemoved(true);
            const input = document.getElementById("sns-lineQr") as HTMLInputElement | null;
            if (input) input.value = "";
          }}
        >
          画像を外す
        </button>
      ) : null}
    </div>
  );
}

/**
 * 設定のカード「SNS・連絡先」(/admin/settings#sns)。X・YouTube・TikTok・Facebook・Threads・LINE のアカウントと、外部の表示の扱いを決める。
 * Instagram は、すでにある連携の設定を読むだけ(ここでは変えない)。
 * 保存は公開できる人だけ(canEdit = false なら、見るだけ)。入力の下には、読み取った行き先を出す(画面は外へ通信しない)
 */
export function LpSnsSettingsForm({ value, instagramHandle, pages, canEdit }: { value: LpSns; instagramHandle: string | null; pages: LpSnsFormPage[]; canEdit: boolean }) {
  const [state, action] = useActionState<LpSnsState, FormData>(saveLpSns, null);
  const [vals, setVals] = useState<Record<SnsAccountKind, string>>(() => ({ x: value.x ?? "", youtube: value.youtube ?? "", tiktok: value.tiktok ?? "", facebook: value.facebook ?? "", threads: value.threads ?? "" }));
  const [lineId, setLineId] = useState(value.lineId ?? "");
  const [confirmEmbeds, setConfirmEmbeds] = useState(value.confirmEmbeds);
  const line = parseLineId(lineId);
  const lineReason = !line.ok ? line.reason : state?.fields?.lineId;
  const handle = instagramHandle ? instagramHandle.replace(/^@/, "") : null;
  return (
    <section id="sns" className="scroll-mt-4">
      <KeepForm action={action} className="card space-y-4" data-lp-sns-settings>
        <h2 className="section-title">SNS・連絡先</h2>
        <p className="text-[12px] leading-relaxed text-soft">
          ページの下のアイコンと、セクション「SNS・動画」のボタンに使います。空の欄は、出しません。アカウント名（@ から始まる名前）か、ブラウザで開いたときの URL を入れてください。
        </p>
        <fieldset disabled={!canEdit} className="space-y-4">
          <div data-sns-field="instagram">
            <p className="label">Instagram</p>
            <p className="text-[13px] leading-relaxed">
              {handle ? (
                <>
                  <span className="font-mono">@{handle}</span>（Instagram 連携の設定を使っています）
                </>
              ) : (
                "まだ登録されていません"
              )}
            </p>
            <Link href="/admin/settings/instagram" className="inline-flex min-h-11 items-center text-[13px] text-foreground underline underline-offset-2">
              Instagram 連携の設定で変える
            </Link>
          </div>
          {SNS_ACCOUNT_KINDS.map((kind) => (
            <AccountField key={kind} kind={kind} first={kind === "x"} value={vals[kind]} onChange={(v) => setVals((p) => ({ ...p, [kind]: v }))} serverReason={state?.fields?.[kind]} />
          ))}
          <div data-sns-field="line">
            <label className="label" htmlFor="sns-lineId">
              LINE の ID
            </label>
            <input
              id="sns-lineId"
              name="lineId"
              className="field touch:min-h-11"
              value={lineId}
              maxLength={SNS_NAME_MAX + 1}
              placeholder="例: @abc1234"
              autoComplete="off"
              spellCheck={false}
              aria-invalid={lineReason ? true : undefined}
              aria-describedby="sns-lineId-info"
              onChange={(e) => setLineId(e.target.value)}
            />
            <div id="sns-lineId-info">{lineReason ? <Reason>{lineReason}</Reason> : line.ok && line.id ? <Converted id="sns-lineId-url" url={lineIdUrl(line.id)} /> : null}</div>
          </div>
          <LineQrField current={value.lineQr} reason={state?.fields?.lineQr} />
          <div>
            <label className="label" htmlFor="sns-privacyPageId">
              プライバシーについてのページ（任意）
            </label>
            <select id="sns-privacyPageId" name="privacyPageId" className="field touch:min-h-11" defaultValue={value.privacyPageId ? String(value.privacyPageId) : ""} aria-describedby="sns-privacy-help">
              <option value="">選ばない</option>
              {pages.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title || `ページ ${p.id}`}
                  {p.published ? "" : "（下書き）"}
                </option>
              ))}
            </select>
            <p id="sns-privacy-help" className="mt-1.5 text-[12px] leading-relaxed text-soft">
              外部の表示（動画・投稿）の近くに、このページへのリンクを出します。公開しているページだけがリンクになります。
            </p>
            {state?.fields?.privacyPageId ? <Reason>{state.fields.privacyPageId}</Reason> : null}
          </div>
          <Switch
            name="confirmEmbeds"
            label="外部の表示を出す前に確認する"
            help="オンにすると、YouTube などの動画や投稿は、見る人が「表示する」を押すまで読み込みません（押すまで、各サービスには何も伝わりません）。X の投稿は、オフでも押したときに表示します。"
            checked={confirmEmbeds}
            onChange={setConfirmEmbeds}
          />
        </fieldset>
        <FormError message={state?.error} />
        {state?.ok && (
          <p role="status" className="text-[13px] text-success">
            {state.ok}
          </p>
        )}
        {canEdit ? (
          <SubmitButton className="btn-primary min-h-11" pendingText="保存中…">
            保存
          </SubmitButton>
        ) : (
          <p className="text-[12px] leading-relaxed text-soft">この画面は見るだけです。変えるには、公開できる権限が必要です。</p>
        )}
      </KeepForm>
    </section>
  );
}

