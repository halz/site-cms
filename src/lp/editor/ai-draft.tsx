"use client";

import { createContext, useContext, useEffect, useId, useRef, useState } from "react";
import type { LpDoc } from "@/lp/core/doc";
import type { DraftTarget } from "@/lp/core/seo-draft";
import { type AiDraftResult, aiDraft } from "./seo-draft-actions";
import type { NotifyOptions } from "./sidebar";

// 「AI で下書き」のボタン(タイトル・説明・写真の説明の欄に付ける。P9c)。
// AI 連携が使えないときは、エディターが環境(AiDraftContext)を渡さない = ボタンも説明も出ない。
// 下書きは欄に入れるだけ(人が打ったのと同じ扱い。公開はしない)。入れたあと 5 秒「元に戻す」を出す。

export type AiDraftEnv = {
  pageId: number;
  /** 今月の残り(null = 上限なし) */
  remaining: number | null;
  /** いまの下書きの内容(保存前の入力も含む) */
  getDoc: () => LpDoc;
  /** 欄に入れる(履歴に 1 手)。変わったか */
  apply: (target: DraftTarget, text: string) => boolean;
  notify: (msg: string, opts?: NotifyOptions) => void;
  /** 使った(または上限だった)あとの、今月の残り */
  used: (remaining: number | null) => void;
};

export const AiDraftContext = createContext<AiDraftEnv | null>(null);

export const AI_DRAFT_TEXT = {
  button: "AI で下書き",
  busy: "作っています…",
  limit: "今月の AI の上限に達しました。翌月から使えます",
  inserted: "AI の下書きを入れました。内容を確かめてください",
  changed: "入力が変わったので、下書きは入れませんでした",
  noPhoto: "AI は写真を見ていません。近くの文章から作ります",
  network: "AI に問い合わせできませんでした。通信の状態を確かめてください",
} as const;

/** 「元に戻す」を出している時間(ms) */
export const AI_DRAFT_UNDO_MS = 5000;

/** 共有の 1 行の id(AiDraftSharedNotes と、それを指すボタンで同じ prefix を使う) */
const sharedNoteId = (prefix: string) => `${prefix}-note`;
const sharedLimitId = (prefix: string) => `${prefix}-limit`;

/**
 * 写真が何枚も並ぶ欄(ギャラリー)の一覧の上に 1 回だけ置く説明(「AI は写真を見ていません…」と、上限のときの 1 行)。
 * 各ボタン(AiDraftButton の sharedNotes に同じ prefix)は、aria-describedby でこの 1 行を指す。AI が使えないときは何も出さない
 */
export function AiDraftSharedNotes({ prefix }: { prefix: string }) {
  const env = useContext(AiDraftContext);
  if (!env) return null;
  return (
    <>
      <p id={sharedNoteId(prefix)} className="text-[12px] leading-relaxed text-soft" data-ai-draft-note>
        {AI_DRAFT_TEXT.noPhoto}
      </p>
      {env.remaining === 0 && (
        <p id={sharedLimitId(prefix)} className="text-[12px] leading-relaxed text-foreground" data-ai-draft-limit>
          {AI_DRAFT_TEXT.limit}
        </p>
      )}
    </>
  );
}

/**
 * 欄の下に置くボタン。sharedNotes = 説明の 1 行を AiDraftSharedNotes で 1 回だけ出しているときの prefix(この欄の下には説明・上限の 1 行を出さず、そちらを指す)。value = 欄のいまの値 / fieldId = 欄の id(入れたあと、フォーカスを移す) / what = 欄の呼び名(読み上げ用。例: 「写真 2 の写真の説明」) /
 * before = 入れる直前に呼ぶ(欄が消えないようにする、など)
 */
export function AiDraftButton({ target, value, fieldId, what, before, sharedNotes }: { target: DraftTarget; value: string; fieldId: string; what: string; before?: () => void; sharedNotes?: string }) {
  const env = useContext(AiDraftContext);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [seen, setSeen] = useState(value);
  const busyRef = useRef(false);
  const mounted = useRef(true);
  const valueRef = useRef(value);
  const btn = useRef<HTMLButtonElement>(null);
  const noteId = useId();
  const limitId = useId();
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  useEffect(() => {
    valueRef.current = value;
  }, [value]);
  // 欄を打ち直したら、前の失敗の 1 行は消す(待っている間の打ち直しは、答えが来たときの 1 行で知らせる)
  if (seen !== value) {
    setSeen(value);
    if (msg && !busy) setMsg(null);
  }
  if (!env) return null;
  const limit = env.remaining === 0;
  const inactive = busy || limit;
  const isAlt = target.kind === "alt";

  const run = async () => {
    if (busyRef.current || limit) return;
    busyRef.current = true;
    setBusy(true);
    setMsg(null);
    const startValue = valueRef.current;
    const r: AiDraftResult = await aiDraft(env.pageId, { doc: env.getDoc(), target }).catch(() => ({ error: AI_DRAFT_TEXT.network }));
    busyRef.current = false;
    if ("ok" in r) env.used(r.remaining);
    else if (r.remaining !== undefined) env.used(r.remaining);
    // 待っている間に、この欄が画面から消えた(別のセクションを選んだ)ときは、入れない
    if (!mounted.current) return;
    setBusy(false);
    if ("error" in r) {
      setMsg(r.error);
      btn.current?.focus();
      return;
    }
    if (valueRef.current !== startValue) {
      // 待っている間に、人がこの欄を書きかえた: 上書きしない
      setMsg(AI_DRAFT_TEXT.changed);
      btn.current?.focus();
      return;
    }
    before?.();
    const changed = r.text === startValue ? false : env.apply(target, r.text);
    env.notify(AI_DRAFT_TEXT.inserted, { undo: changed, ms: AI_DRAFT_UNDO_MS });
    document.getElementById(fieldId)?.focus();
  };

  const describedBy =
    (sharedNotes ? [sharedNoteId(sharedNotes), limit ? sharedLimitId(sharedNotes) : null] : [isAlt ? noteId : null, limit ? limitId : null]).filter(Boolean).join(" ") || undefined;
  return (
    <div className="mt-2 space-y-1" data-ai-draft={target.kind}>
      <button
        ref={btn}
        type="button"
        className="btn-secondary min-h-11 max-w-full aria-disabled:cursor-not-allowed aria-disabled:opacity-60"
        aria-disabled={inactive || undefined}
        aria-busy={busy || undefined}
        aria-label={busy ? `${AI_DRAFT_TEXT.busy}（${what}）` : `${AI_DRAFT_TEXT.button}（${what}）`}
        aria-describedby={describedBy}
        onClick={() => void run()}
      >
        {busy ? AI_DRAFT_TEXT.busy : AI_DRAFT_TEXT.button}
      </button>
      {isAlt && !sharedNotes && (
        <p id={noteId} className="text-[12px] leading-relaxed text-soft" data-ai-draft-note>
          {AI_DRAFT_TEXT.noPhoto}
        </p>
      )}
      {limit && !sharedNotes && (
        <p id={limitId} className="text-[12px] leading-relaxed text-foreground" data-ai-draft-limit>
          {AI_DRAFT_TEXT.limit}
        </p>
      )}
      {msg && (
        <p role="alert" className="text-[12px] leading-relaxed text-danger" data-ai-draft-msg>
          {msg}
        </p>
      )}
    </div>
  );
}
