"use client";

import { useActionState, useEffect, useState } from "react";
import { charLength, clipChars, SCHEMA_TYPE_LABELS, SCHEMA_TYPES, SEO_LIMITS, type LpSeoSettings, type SchemaType } from "@/lp/core/seo-settings";
import { FormError, KeepForm, SubmitButton } from "@/lp/host/ui";
import { type LpSeoSettingsState, saveLpSeoSettings } from "./seo-actions";

export type LpSeoFormValue = Pick<LpSeoSettings, "siteName" | "siteDescription" | "shareImage" | "indexable" | "aiSearch" | "aiTraining" | "googleVerification" | "bingVerification" | "indexNow" | "llmsTxt"> & {
  /** 選んでいる種類(未設定なら、業種から決まる種類) */
  schemaType: SchemaType;
};

const OFF_NOTE = "検索に載せない設定のため、いまは使われません";
const REG_NOTE = "画面の名前は変わることがあります";

/**
 * スイッチ(button role="switch")。状態は文字「オン / オフ」でも示す(色だけに頼らない)。
 * トラックは 44×26px、押せる範囲は高さ 44px 以上。値は隠しの入力で送る
 */
function Switch({ name, label, help, more, checked, onChange, disabled, note }: { name: string; label: string; help: string; /** 続きの説明(「詳しく見る」の中に畳む) */ more?: string; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean; note?: string | null }) {
  const id = `seo-${name}`;
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3" data-switch={name}>
      <p id={`${id}-label`} className="col-start-1 text-[14px] font-medium">
        {label}
      </p>
      {/* 狭い画面では、説明を、スイッチの下の全幅に置く(スイッチの横だと、1 行が 18 文字ほどになり、短い文でも 4 行を超える) */}
      <p id={`${id}-help`} className="col-start-1 mt-1 text-[12px] leading-relaxed text-soft max-sm:col-span-2">
        {help}
      </p>
      {more ? (
        <details className="group col-start-1 mt-0.5 max-sm:col-span-2" data-switch-more={name}>
          {/* 閉じているときは「詳しく見る ▾」、開いているときは「閉じる ▴」(▾▴ は読み上げない。設定の「札の見かた」と同じ形) */}
          <summary className="inline-flex min-h-11 min-w-11 cursor-pointer items-center text-[12px] font-medium text-foreground">
            <span className="group-open:hidden">
              <span className="underline underline-offset-2">詳しく見る</span>
              <span aria-hidden> ▾</span>
            </span>
            <span className="hidden group-open:inline">
              <span className="underline underline-offset-2">閉じる</span>
              <span aria-hidden> ▴</span>
            </span>
          </summary>
          <p id={`${id}-more`} className="pb-1 text-[12px] leading-relaxed text-soft">
            {more}
          </p>
        </details>
      ) : null}
      {note ? (
        <p id={`${id}-note`} className="col-start-1 mt-1 text-[12px] leading-relaxed text-soft max-sm:col-span-2">
          {note}
        </p>
      ) : null}
      <input type="hidden" name={name} value={checked ? "on" : "off"} />
      <button
        id={`${id}-switch`}
        type="button"
        role="switch"
        aria-checked={checked}
        aria-disabled={disabled || undefined}
        aria-labelledby={`${id}-label`}
        aria-describedby={`${id}-help${note ? ` ${id}-note` : ""}`}
        onClick={() => {
          if (!disabled) onChange(!checked);
        }}
        className={`col-start-2 row-span-4 row-start-1 max-sm:row-span-1 flex min-h-11 min-w-[6rem] shrink-0 items-center gap-2 rounded-full px-1 text-[13px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-50 ${disabled ? "opacity-50" : ""}`}
      >
        <span aria-hidden className={`relative inline-block h-[26px] w-11 shrink-0 rounded-full transition-colors ${checked ? "bg-primary" : "bg-soft"}`}>
          <span className={`absolute top-[3px] size-5 rounded-full bg-white shadow transition-[left] ${checked ? "left-[21px]" : "left-[3px]"}`} />
        </span>
        <span className="min-w-7 whitespace-nowrap text-foreground">{checked ? "オン" : "オフ"}</span>
      </button>
    </div>
  );
}

/** シェアしたときの画像。選んだ画像は、中央を 1.91:1 で切った枠の見え方を出す */
function ShareImageField({ current }: { current: string | null }) {
  const [preview, setPreview] = useState<string | null>(null);
  const [removed, setRemoved] = useState(false);
  useEffect(() => () => {
    if (preview) URL.revokeObjectURL(preview);
  }, [preview]);
  const shown = preview ?? (removed ? null : current);
  return (
    <div>
      <label className="label" htmlFor="seo-shareImage">
        シェアしたときの画像
      </label>
      <p id="seo-shareImage-help" className="mb-2 text-[12px] leading-relaxed text-soft">
        LINE・X・Facebook などで URL を送ったときに出る画像です。1200×630 の横長がおすすめです。選ばないときは、店名とキャッチコピーから自動で作ります。
      </p>
      <div className="mb-2 aspect-[1.91/1] w-full max-w-sm overflow-hidden rounded-lg border border-line-strong bg-muted" data-share-preview>
        {shown ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={shown} alt="シェアしたときの画像の見え方" className="size-full object-cover" />
        ) : (
          <p className="flex size-full items-center justify-center px-3 text-center text-[12px] text-soft">画像は選んでいません（店名とキャッチコピーから自動で作ります）</p>
        )}
      </div>
      <input
        id="seo-shareImage"
        name="shareImage"
        type="file"
        accept="image/jpeg,image/png,image/webp"
        aria-describedby="seo-shareImage-help"
        className="field touch:min-h-11"
        onChange={(e) => {
          const f = e.target.files?.[0];
          setPreview(f ? URL.createObjectURL(f) : null);
          if (f) setRemoved(false);
        }}
      />
      <p className="mt-1.5 text-[12px] text-soft">JPEG・PNG・WebP。2MB までです。</p>
      <input type="hidden" name="removeShareImage" value={removed ? "1" : "0"} />
      {shown ? (
        <button
          type="button"
          className="btn-secondary mt-2 touch:h-11"
          onClick={() => {
            setPreview(null);
            setRemoved(true);
            const input = document.getElementById("seo-shareImage") as HTMLInputElement | null;
            if (input) input.value = "";
          }}
        >
          画像を外す
        </button>
      ) : null}
    </div>
  );
}

/** サイトの設定「検索と AI への表示」(/admin/settings/search)。保存は公開できる人だけ(canEdit = false なら、見るだけ) */
export function LpSeoSettingsForm({ value, canEdit }: { value: LpSeoFormValue; canEdit: boolean }) {
  const [saves, setSaves] = useState(0);
  const [state, action] = useActionState<LpSeoSettingsState, FormData>(async (prev, fd) => {
    const r = await saveLpSeoSettings(prev, fd);
    if (r?.ok) setSaves((n) => n + 1);
    return r;
  }, null);
  const [indexable, setIndexable] = useState(value.indexable);
  const [aiSearch, setAiSearch] = useState(value.aiSearch);
  const [aiTraining, setAiTraining] = useState(value.aiTraining);
  const [indexNow, setIndexNow] = useState(value.indexNow);
  const [llmsTxt, setLlmsTxt] = useState(value.llmsTxt);
  const [siteName, setSiteName] = useState(value.siteName);
  const [description, setDescription] = useState(value.siteDescription);
  const off = !indexable;
  return (
    <KeepForm action={action} className="card space-y-5" data-lp-seo-settings>
      <fieldset disabled={!canEdit} className="space-y-5">
        <div>
          <label className="label" htmlFor="seo-schemaType">
            お店の種類
          </label>
          <select id="seo-schemaType" name="schemaType" className="field touch:min-h-11" defaultValue={value.schemaType} aria-describedby="seo-schemaType-help">
            {SCHEMA_TYPES.map((t) => (
              <option key={t} value={t}>
                {SCHEMA_TYPE_LABELS[t]}
              </option>
            ))}
          </select>
          <p id="seo-schemaType-help" className="mt-1.5 text-[12px] leading-relaxed text-soft">
            検索サービスに「どんなお店か」を伝えるために使います。候補にない場合は「その他のお店」を選びます。
          </p>
        </div>

        <div>
          <label className="label" htmlFor="seo-siteName">
            サイト名
          </label>
          {/* 上限は input の maxLength ではなく、保存と同じ「文字単位」で切る(maxLength は「𠮷」を 2 文字と数える) */}
          <input id="seo-siteName" name="siteName" className="field touch:min-h-11" value={siteName} onChange={(e) => setSiteName(clipChars(e.target.value, SEO_LIMITS.siteName))} aria-describedby="seo-siteName-help seo-siteName-count" />
          <p id="seo-siteName-help" className="mt-1.5 text-[12px] leading-relaxed text-soft">
            空のときは、「設定 → 店舗情報」の店名を使います。
          </p>
          <p id="seo-siteName-count" className="mt-1.5 text-right text-[12px] text-soft" aria-live="polite">
            {charLength(siteName)} / {SEO_LIMITS.siteName} 文字
          </p>
        </div>

        <div>
          <label className="label" htmlFor="seo-siteDescription">
            サイトの説明（ページに説明がないときに使います）
          </label>
          <textarea
            id="seo-siteDescription"
            name="siteDescription"
            rows={3}
            className="field"
            value={description}
            onChange={(e) => setDescription(clipChars(e.target.value, SEO_LIMITS.siteDescription))}
            aria-describedby="seo-siteDescription-count"
          />
          <p id="seo-siteDescription-count" className="mt-1.5 text-right text-[12px] text-soft" aria-live="polite">
            {charLength(description)} / {SEO_LIMITS.siteDescription} 文字
          </p>
        </div>

        <ShareImageField key={saves} current={value.shareImage} />

        <Switch name="indexable" label="検索サービスに載せる" help="オフにすると、Google や Bing などの検索にお店のページが出なくなります（公開前の確認や、一時的に隠したいときに使います）。" checked={indexable} onChange={setIndexable} />
        <Switch
          name="aiSearch"
          label="AI 検索に表示する"
          help="ChatGPT・Claude・Perplexity などが、質問に答えるときにお店のページを調べて紹介できるようにします。オフにしても、Google・Bing の通常の検索には影響しません。"
          more="オフにすると、これらの AI の答えにお店が出なくなることがあります。"
          checked={aiSearch}
          onChange={setAiSearch}
          disabled={off}
          note={off ? OFF_NOTE : null}
        />
        <Switch
          name="aiTraining"
          label="AI の学習に使わせる"
          help="お店のページの文章や写真を、AI が学習するために集めてよいかを選びます。オフにしても、検索や AI 検索への表示は変わらない、と各社が説明しています。"
          more="利用者の操作でその場で読みに来る AI は、この設定に従わないことがあります。"
          checked={aiTraining}
          onChange={setAiTraining}
          disabled={off}
          note={off ? OFF_NOTE : null}
        />

        <div>
          <label className="label" htmlFor="seo-googleVerification">
            Google の所有確認コード
          </label>
          <input id="seo-googleVerification" name="googleVerification" className="field touch:min-h-11" autoComplete="off" spellCheck={false} defaultValue={value.googleVerification} aria-describedby="seo-verify-help" />
        </div>
        <div>
          <label className="label" htmlFor="seo-bingVerification">
            Bing の所有確認コード
          </label>
          <input id="seo-bingVerification" name="bingVerification" className="field touch:min-h-11" autoComplete="off" spellCheck={false} defaultValue={value.bingVerification} aria-describedby="seo-verify-help" />
          <p id="seo-verify-help" className="mt-1.5 text-[12px] leading-relaxed text-soft">
            英数字と - _ の 10〜120 文字です。タグ（&lt;meta …&gt;）を丸ごと貼っても、コードだけを取り出します。
          </p>
        </div>

        <details className="rounded-lg border border-border">
          <summary className="flex min-h-11 cursor-pointer items-center px-3 text-[14px] font-medium">詳しい設定</summary>
          <div className="space-y-5 border-t border-border p-3">
            <Switch
              name="indexNow"
              label="公開したときに Bing などへ知らせる"
              help="ページを公開・更新したとき、対応する検索サービス（Bing など）へすぐに知らせます。Google は対応していません。"
              checked={indexNow}
              onChange={setIndexNow}
              disabled={off}
              note={off ? OFF_NOTE : null}
            />
            <Switch
              name="llmsTxt"
              label="AI 向けの案内ファイルを出す"
              help="お店の概要とページの一覧を書いた、AI 向けの案内ファイルを出します。ふつうはオフのままで問題ありません。"
              more="Google は使わないと明記しており、ほかの AI が使うという公式の説明は確認できていません。"
              checked={llmsTxt}
              onChange={setLlmsTxt}
            />
          </div>
        </details>

        <div className="flex flex-wrap items-center gap-3">
          <SubmitButton className="btn-primary h-11! min-w-24!">保存</SubmitButton>
          {state?.ok && (
            <p role="status" className="text-[13px] text-success">
              {state.ok}
            </p>
          )}
        </div>
        <FormError message={state?.error} />
      </fieldset>
    </KeepForm>
  );
}

/** 登録の案内(自動では登録しない)。画面の名前や手順は変わるので、各行に添える */
export function LpSearchRegistrationCard() {
  const steps = [
    "Google Search Console（無料）を開き、サイトのアドレスを追加します。",
    "「HTML タグ」で表示されるコードを、上の「Google の所有確認コード」に貼って保存します。",
    "保存したら、Search Console に戻って「確認」を押します。",
    "Bing Webmaster Tools は、Search Console から取り込むか、所有確認コードを入れて確認します。",
  ];
  return (
    <section className="card space-y-3" data-lp-search-registration>
      <h2 className="section-title">検索サービスへの登録のしかた</h2>
      <p className="text-[13px] leading-relaxed text-soft">登録は、自動ではしません。ご自身で、次の順に進めてください。</p>
      <p className="text-[12px] text-soft">{REG_NOTE}</p>
      <ol className="list-decimal space-y-3 pl-5 text-[14px] leading-relaxed">
        {steps.map((t) => (
          <li key={t}>
            {t}
          </li>
        ))}
      </ol>
    </section>
  );
}
