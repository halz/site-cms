"use client";

import { useActionState, useId, useState, useTransition } from "react";
import { KeepForm } from "@/components/keep-form";
import { FormError } from "@/components/page-header";
import { SubmitButton } from "@/components/submit-button";
import { Tag } from "@/components/ui";
import { AI_FEATURE_LABELS, AI_MODEL_SUGGESTIONS, AI_PROVIDER_LABELS, AI_PROVIDERS, type AiFeatureConfig, type AiFeatureId, type AiProviderId, isLocalUrl } from "@/lib/domain/ai";
import { type AiFormState, fetchAiModels, saveAiCredentials, saveAiFeature, testAiConnection } from "./actions";

/** モデルの一覧を取れる接続先 */
const LISTABLE: AiProviderId[] = ["anthropic", "openai", "gemini", "openai_compatible"];

function Result({ state }: { state: AiFormState }) {
  return (
    <>
      <FormError message={state?.error} />
      {state?.ok && <p className="text-[13px] text-success">{state.ok}</p>}
    </>
  );
}

/** 機能ごとの接続先・モデル */
export function FeatureForm({
  feature,
  config,
  ready,
  lp,
}: {
  feature: AiFeatureId;
  config: AiFeatureConfig;
  ready: Record<AiProviderId, boolean>;
  lp?: { enabled: boolean; monthlyLimit: number | null; lpEnabled: boolean; usedThisMonth: number };
}) {
  const id = useId();
  const [state, action] = useActionState<AiFormState, FormData>(saveAiFeature.bind(null, feature), null);
  const [provider, setProvider] = useState<AiProviderId>(config.provider);
  const [model, setModel] = useState(config.model);
  const [models, setModels] = useState<Partial<Record<AiProviderId, string[]>>>({});
  const [test, setTest] = useState<AiFormState>(null);
  const [busy, start] = useTransition();
  const options = [...new Set([...(models[provider] ?? []), ...AI_MODEL_SUGGESTIONS[provider]])];

  return (
    <KeepForm action={action} className="card space-y-4">
      <div className="flex items-center gap-2">
        <h3 className="text-[14px] font-medium">{AI_FEATURE_LABELS[feature]}</h3>
        {!ready[provider] && <Tag tone="amber">接続先が未設定</Tag>}
      </div>
      {feature === "ocr" && <p className="text-[12px] leading-relaxed text-soft">伝票の写真を読むので、画像を読めるモデルを選んでください。</p>}
      {feature === "lp" && <p className="text-[12px] leading-relaxed text-soft">LP の編集画面で、選んだ部分の文章などを AI に書き直してもらう機能です。</p>}

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor={`${id}-p`}>
            接続先
          </label>
          <select id={`${id}-p`} name="provider" className="field" value={provider} onChange={(e) => setProvider(e.target.value as AiProviderId)}>
            {AI_PROVIDERS.map((p) => (
              <option key={p} value={p}>
                {AI_PROVIDER_LABELS[p]}
                {ready[p] ? "" : "（未設定）"}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="label" htmlFor={`${id}-m`}>
            モデル
          </label>
          <input id={`${id}-m`} name="model" className="field" list={`${id}-list`} value={model} onChange={(e) => setModel(e.target.value)} autoCapitalize="none" autoCorrect="off" spellCheck={false} placeholder="モデル名" required />
          <datalist id={`${id}-list`}>
            {options.map((m) => (
              <option key={m} value={m} />
            ))}
          </datalist>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {LISTABLE.includes(provider) && (
          <button
            type="button"
            className="btn-ghost"
            disabled={busy || !ready[provider]}
            onClick={() =>
              start(async () => {
                setTest(null);
                const list = await fetchAiModels(provider);
                setModels((m) => ({ ...m, [provider]: list }));
                setTest(list.length ? { ok: `${list.length} 件のモデルを候補に出しました（モデル欄をクリック）` } : { error: "モデルの一覧を取得できませんでした" });
              })
            }
          >
            モデルの一覧を取得
          </button>
        )}
        <button
          type="button"
          className="btn-secondary"
          disabled={busy || !ready[provider]}
          onClick={() => {
            setTest(null); // 前回の結果を消してから試す
            start(async () => setTest(await testAiConnection(feature, provider, model)));
          }}
        >
          {busy ? "確認中…" : "接続を試す"}
        </button>
        <span className="text-[12px] text-subtle">保存前の内容で試せます（短い問い合わせを 1 回送ります）。</span>
      </div>
      <Result state={test} />

      {lp && (
        <div className="space-y-3 border-t border-border pt-3">
          <label className="flex items-start gap-2 text-[14px]">
            <input type="checkbox" name="enabled" defaultChecked={lp.enabled} className="mt-0.5 size-4 accent-[var(--accent)]" />
            <span>
              LP の AI 編集を使う
              <span className="block text-[12px] leading-relaxed text-soft">オンにすると、LP の編集画面に「AI に頼む」が出ます（LP を編集できる人が使えます）。{!lp.lpEnabled && " いまは LP 作成の機能がオフです。"}</span>
            </span>
          </label>
          <div className="max-w-xs">
            <label className="label" htmlFor={`${id}-limit`}>
              月の上限（回）
            </label>
            <input id={`${id}-limit`} name="monthlyLimit" type="number" min={0} step={1} inputMode="numeric" className="field" defaultValue={lp.monthlyLimit ?? ""} placeholder="空欄で上限なし" />
            <p className="mt-1.5 text-[12px] text-soft">今月の利用: {lp.usedThisMonth} 回。上限に達すると、翌月まで AI 編集は使えません。</p>
          </div>
        </div>
      )}

      <Result state={state} />
      <SubmitButton className="btn-primary" pendingText="保存中…">
        保存
      </SubmitButton>
    </KeepForm>
  );
}

export type CredentialsView = {
  provider: AiProviderId;
  ready: boolean;
  values: Record<string, string | null>; // 秘密でない項目(リージョンなど)
  secrets: Record<string, string | null>; // 秘密の項目の伏せ字(未設定なら null)
  envKey: boolean; // Anthropic: 画面では未設定だが、環境変数 ANTHROPIC_API_KEY がある
};

type Field = { key: string; label: string; placeholder?: string; multiline?: boolean; hint?: string };

const FIELDS: Record<AiProviderId, Field[]> = {
  anthropic: [{ key: "apiKey", label: "API キー", placeholder: "sk-ant-…" }],
  bedrock: [
    { key: "region", label: "リージョン", placeholder: "us-east-1" },
    { key: "apiKey", label: "Bedrock の API キー", hint: "API キーか、下のアクセスキーとシークレットの組のどちらかを入力します。" },
    { key: "accessKeyId", label: "アクセスキー ID" },
    { key: "secretAccessKey", label: "シークレットアクセスキー" },
  ],
  vertex: [
    { key: "projectId", label: "プロジェクト ID" },
    { key: "region", label: "リージョン", placeholder: "global" },
    { key: "serviceAccountJson", label: "サービスアカウントの鍵（JSON）", multiline: true, hint: "Google Cloud でダウンロードした鍵のファイルの中身を、そのまま貼り付けます。" },
  ],
  foundry: [
    { key: "resource", label: "リソース名", hint: "https://{リソース名}.services.ai.azure.com の {リソース名} の部分です。" },
    { key: "apiKey", label: "API キー" },
  ],
  openai: [{ key: "apiKey", label: "API キー", placeholder: "sk-…" }],
  gemini: [{ key: "apiKey", label: "API キー" }],
  openai_compatible: [
    { key: "baseUrl", label: "接続先の URL", placeholder: "https://llm.example.com/v1", hint: "Ollama・LM Studio・vLLM など、OpenAI と同じ形の API の URL（…/v1 まで）。" },
    { key: "apiKey", label: "API キー（必要な場合だけ）" },
  ],
};

/** 接続先ごとの認証情報 */
export function CredentialsForm({ view }: { view: CredentialsView }) {
  const id = useId();
  const [state, action] = useActionState<AiFormState, FormData>(saveAiCredentials.bind(null, view.provider), null);
  const [baseUrl, setBaseUrl] = useState(view.values.baseUrl ?? "");
  return (
    <details className="card group">
      <summary className="flex cursor-pointer list-none items-center gap-2">
        <span className="flex-1 text-[14px] font-medium">{AI_PROVIDER_LABELS[view.provider]}</span>
        {view.ready ? <Tag tone="green">{view.envKey ? "設定済み（環境変数）" : "設定済み"}</Tag> : <Tag>未設定</Tag>}
        <span className="text-[12px] text-subtle group-open:hidden">開く</span>
      </summary>
      <KeepForm action={action} className="mt-4 space-y-3">
        {FIELDS[view.provider].map((f) => {
          const isSecret = f.key in view.secrets;
          const masked = view.secrets[f.key];
          return (
            <div key={f.key}>
              <label className="label" htmlFor={`${id}-${f.key}`}>
                {f.label}
                {isSecret && masked && <span className="ml-2 text-subtle">設定済み {masked}</span>}
              </label>
              {f.multiline ? (
                <textarea
                  id={`${id}-${f.key}`}
                  name={f.key}
                  className="field font-mono text-[12px]"
                  rows={4}
                  placeholder={isSecret && masked ? "変えるときだけ貼り付け" : f.placeholder}
                  autoComplete="off"
                  spellCheck={false}
                />
              ) : (
                <input
                  id={`${id}-${f.key}`}
                  name={f.key}
                  type={isSecret ? "password" : "text"}
                  className="field"
                  defaultValue={isSecret ? "" : (view.values[f.key] ?? "")}
                  placeholder={isSecret && masked ? "変えるときだけ入力" : f.placeholder}
                  autoComplete={isSecret ? "new-password" : "off"}
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  onChange={f.key === "baseUrl" ? (e) => setBaseUrl(e.target.value) : undefined}
                />
              )}
              {f.hint && <p className="mt-1.5 text-[12px] leading-relaxed text-soft">{f.hint}</p>}
              {isSecret && masked && (
                <label className="mt-1.5 flex items-center gap-2 text-[12px] text-soft">
                  <input type="checkbox" name={`clear_${f.key}`} className="size-3.5 accent-[var(--accent)]" />
                  この値を削除する
                </label>
              )}
            </div>
          );
        })}
        {view.provider === "anthropic" && view.envKey && <p className="text-[12px] leading-relaxed text-soft">いまは環境変数 ANTHROPIC_API_KEY のキーで接続しています。ここに入力すると、こちらが優先されます。</p>}
        {view.provider === "openai_compatible" && baseUrl && isLocalUrl(baseUrl) && (
          <p className="banner-warning text-[12px]">
            この URL は、このシステムを動かしているサーバーから見た場所です。Vercel などのクラウドで動かしている場合、お店の PC の localhost や社内のアドレスには届きません。インターネットから届く URL（社外に公開したサーバーやトンネルなど）を指定してください。
          </p>
        )}
        <Result state={state} />
        <SubmitButton className="btn-primary" pendingText="保存中…">
          保存
        </SubmitButton>
      </KeepForm>
    </details>
  );
}
