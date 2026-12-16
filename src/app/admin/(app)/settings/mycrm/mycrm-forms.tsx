"use client";

import Link from "next/link";
import { useRef, useState, useTransition } from "react";
import { FormError } from "@/components/page-header";
import { disconnectMycrm, importNow, type MycrmFormState, saveMycrm, setMycrmEmbed, setMycrmEmbedGrant, testMycrm } from "./actions";

function Result({ state }: { state: MycrmFormState }) {
  if (!state) return null;
  return (
    <div className="space-y-1" aria-live="polite">
      <FormError message={state.error} />
      {state.ok && (
        <p className="text-[13px] text-success" role="status">
          {state.ok}
        </p>
      )}
      {state.detail && (
        <p className="min-w-0 break-words text-[13px]" data-mycrm-result-detail>
          {state.detail}
        </p>
      )}
      {state.link && (
        <p className="text-[13px]">
          <Link href={state.link.href} className="underline" data-mycrm-result-link>
            {state.link.label}
          </Link>
        </p>
      )}
    </div>
  );
}

const GRANT_LABELS = { edit: "MyCRM の中で、ページを作る・直す(下書きまで)", publish: "MyCRM の中で、ページを公開する" } as const;
const PUBLISH_NOTE = "お客様に見えるページが変わります";
const BTN = "h-11! px-4!"; // 指で押しやすい高さ(44px 以上)

/** 設定(スイッチ・URL・キー)と、接続テスト・今すぐ取り込む・接続の解除 */
export function MycrmForm({ initial }: { initial: { enabled: boolean; url: string; keyLast4: string | null; connected: boolean } }) {
  const formRef = useRef<HTMLFormElement>(null);
  const [pending, start] = useTransition();
  const [state, setState] = useState<MycrmFormState>(null);
  const run = (fn: () => Promise<MycrmFormState>, clearKey = false) =>
    start(async () => {
      setState(null);
      const r = await fn();
      setState(r);
      if (clearKey && !r?.error) {
        const k = formRef.current?.elements.namedItem("key");
        if (k instanceof HTMLInputElement) k.value = ""; // 保存したあとは、入力欄にキーを残さない
      }
    });
  const data = () => new FormData(formRef.current ?? undefined);

  return (
    <section className="card space-y-4" aria-label="MyCRM 連携の設定">
      <h3 className="text-[15px] font-semibold">設定</h3>
      <form
        ref={formRef}
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          run(() => saveMycrm(null, data()), true);
        }}
      >
        <label className="flex min-h-11 items-center gap-2.5 text-[14px]">
          <input type="checkbox" name="enabled" defaultChecked={initial.enabled} className="size-5 accent-[var(--accent)]" />
          <span>MyCRM 連携を使う</span>
        </label>
        {/* 新しくつなぐときだけ選べる(すでにつないであるお店は、下の「MyCRM の中に表示する」の欄のスイッチで変える) */}
        {!initial.connected && (
          <div className="space-y-1">
            <label className="flex min-h-11 items-start gap-2.5 text-[14px]">
              <input type="checkbox" name="embed" defaultChecked className="mt-0.5 size-5 accent-[var(--accent)]" />
              <span>
                MyCRM の中に表示する
                <span className="block text-[12px] leading-relaxed text-subtle">MyCRM の左のメニューから、この管理画面を開けるようになります。あとから切り替えられます。</span>
              </span>
            </label>
            <label className="ml-7 flex min-h-11 items-start gap-2.5 text-[14px]">
              <input type="checkbox" name="embedEdit" defaultChecked className="mt-0.5 size-5 accent-[var(--accent)]" />
              <span>{GRANT_LABELS.edit}</span>
            </label>
            <label className="ml-7 flex min-h-11 items-start gap-2.5 text-[14px]">
              <input type="checkbox" name="embedPublish" className="mt-0.5 size-5 accent-[var(--accent)]" />
              <span>
                {GRANT_LABELS.publish}
                <span className="block text-[12px] leading-relaxed text-subtle">{PUBLISH_NOTE}</span>
              </span>
            </label>
          </div>
        )}
        <div>
          <label className="label" htmlFor="mycrm-url">
            MyCRM の URL
          </label>
          <input
            id="mycrm-url"
            name="url"
            type="url"
            inputMode="url"
            defaultValue={initial.url}
            className="field touch:min-h-11 min-w-0 font-mono"
            placeholder="https://"
            aria-describedby="mycrm-url-hint"
            autoComplete="off"
            spellCheck={false}
            maxLength={300}
          />
          <p id="mycrm-url-hint" className="mt-1.5 text-[12px] leading-relaxed text-subtle">
            MyCRM の入り口の URL を入れます。/ のあとは要りません。
          </p>
        </div>
        <div>
          <label className="label" htmlFor="mycrm-key">
            API キー{" "}
            {initial.keyLast4 ? <span className="text-success">設定済み(…末尾 4 文字: {initial.keyLast4})</span> : <span className="text-warning">未設定</span>}
          </label>
          <input
            id="mycrm-key"
            name="key"
            type="password"
            autoComplete="off"
            spellCheck={false}
            className="field touch:min-h-11 min-w-0 font-mono"
            placeholder={initial.keyLast4 ? "変えるときだけ入力" : "mycrm_…"}
            maxLength={300}
          />
          <p className="mt-1.5 text-[12px] leading-relaxed text-subtle">キーは、保存したあと画面に出ません。MyCRM の「連携の設定」で発行します。</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="submit" className={`btn-primary ${BTN}`} disabled={pending}>
            {pending ? "処理中…" : "保存"}
          </button>
          <button type="button" className={`btn-secondary ${BTN}`} disabled={pending} onClick={() => run(() => testMycrm(null, data()))}>
            接続テスト
          </button>
        </div>
      </form>
      <Result state={state} />
      {initial.connected && (
        <div className="flex flex-wrap gap-2 border-t border-border pt-4">
          <button type="button" className={`btn-secondary ${BTN}`} disabled={pending} onClick={() => run(() => importNow())}>
            今すぐ取り込む
          </button>
          <button
            type="button"
            className={`btn-danger ${BTN}`}
            disabled={pending}
            onClick={() => {
              const name = `MyCRM 連携${initial.keyLast4 ? `(キー …${initial.keyLast4})` : ""}`;
              if (!window.confirm(`「${name}」を解除します。保存したキーと、取り込んだメニュー・スタッフ・キャンペーンを消します(MyCRM 側のデータは変わりません)。よろしいですか?`)) return;
              run(() => disconnectMycrm());
            }}
          >
            接続を解除
          </button>
        </div>
      )}
    </section>
  );
}

/** 「MyCRM の中に表示する」。つないであるときだけ出す(page.tsx)。切り替えると、すぐ保存して MyCRM へ知らせる */
export function EmbedSwitch({ initial, edit, publish }: { initial: boolean; edit: boolean; publish: boolean }) {
  const [pending, start] = useTransition();
  const [on, setOn] = useState(initial);
  const [grants, setGrants] = useState({ edit, publish });
  const [state, setState] = useState<MycrmFormState>(null);
  const grant = (kind: "edit" | "publish", next: boolean) => {
    setGrants((g) => ({ ...g, [kind]: next }));
    start(async () => {
      setState(null);
      const r = await setMycrmEmbedGrant(kind, next);
      setState(r);
      if (r?.error) setGrants((g) => ({ ...g, [kind]: !next }));
    });
  };
  return (
    <section className="card space-y-3" aria-label="MyCRM の中に表示する">
      <h3 className="text-[15px] font-semibold">MyCRM の中に表示する</h3>
      <p className="text-[13px] leading-relaxed text-soft">
        オンにすると、MyCRM の「ウェブサイト」の画面の中に、この管理画面が表示されます。MyCRM のオーナーは、パスワードなしでここへ入れます(権限は通常のスタッフと同じで、オーナー専用の操作はできません)。
      </p>
      <label className="flex min-h-11 items-center gap-2.5 text-[14px]">
        <input
          type="checkbox"
          name="embed"
          checked={on}
          disabled={pending}
          className="size-5 accent-[var(--accent)]"
          onChange={(e) => {
            const next = e.target.checked;
            setOn(next);
            start(async () => {
              setState(null);
              const r = await setMycrmEmbed(next);
              setState(r);
              if (r?.error) setOn(!next);
            });
          }}
        />
        <span>MyCRM の中に表示する</span>
      </label>
      {on && (
        <div className="ml-7 space-y-1 border-l border-border pl-3" data-embed-grants>
          <p className="text-[12px] leading-relaxed text-subtle">ここから下は、MyCRM の中から入った人だけに効きます。共通パスワードで入ったスタッフの権限は、変わりません。</p>
          <label className="flex min-h-11 items-start gap-2.5 text-[14px]">
            <input type="checkbox" name="embedEdit" checked={grants.edit} disabled={pending} className="mt-0.5 size-5 accent-[var(--accent)]" onChange={(e) => grant("edit", e.target.checked)} />
            <span>{GRANT_LABELS.edit}</span>
          </label>
          <label className="flex min-h-11 items-start gap-2.5 text-[14px]">
            <input type="checkbox" name="embedPublish" checked={grants.publish} disabled={pending} className="mt-0.5 size-5 accent-[var(--accent)]" onChange={(e) => grant("publish", e.target.checked)} />
            <span>
              {GRANT_LABELS.publish}
              <span className="block text-[12px] leading-relaxed text-subtle">{PUBLISH_NOTE}</span>
            </span>
          </label>
        </div>
      )}
      <Result state={state} />
    </section>
  );
}
