"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { CheckIcon, Tag } from "@/lp/host/ui";
import { FOCUS_RING } from "@/lp/editor/modal";
import { clipText, materialBlocks, SETUP_PASTE_MAX, SETUP_POSTS_MAX, type SetupMaterial } from "@/lp/core/setup-ai";
import type { SetupAiFail } from "./ai-actions";

// かんたん開設の AI(P11b)の、手順 2 の中の部品。画面の状態(材料・待つ・失敗)は materials.tsx が持ち、ここは見せるだけ

export type SetupIgPost = { id: string; src: string | null; alt: string; video: boolean; caption: string };
/** Instagram の取り込み。null = 連携が未設定 */
export type SetupIg = { posts: SetupIgPost[] } | null;

const BTN_SECONDARY = `btn-secondary h-11! px-4! text-[14px]! ${FOCUS_RING}`;
const BTN_PRIMARY = `btn-primary h-11! px-5! text-[14px]! ${FOCUS_RING}`;
const BLUE = "rounded-lg border border-[var(--tag-blue-border)] bg-[var(--tag-blue-bg)] px-3 py-2 text-[13px] leading-relaxed text-[var(--tag-blue-text)]";

/** 見出しに、画面が切り替わったときの目印の場所(キーボードの人が迷わないように、切り替わったらここへ移す) */
function useFocusOnMount<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  useEffect(() => {
    ref.current?.focus();
  }, []);
  return ref;
}

/** 材料の前に出す説明(AI に渡す内容の約束)と、残りの回数 */
export function AiNote({ remaining }: { remaining: number | null }) {
  return (
    <div className="space-y-2">
      <p className={BLUE} data-testid="setup-ai-note">
        AIには、ここで選んだ・貼った内容だけを渡します。口コミやお客様の写真は使いません。書かれていない数字や住所は、作らずに空のままにします。
      </p>
      <p className="text-[13px] text-soft" data-testid="setup-ai-status">
        {remaining === null ? "AI: オン" : `AI: オン(今月あと ${remaining} 回)`}
      </p>
    </div>
  );
}

/** カード「文章を貼り付ける」 */
export function PasteCard({ paste, onPaste }: { paste: string; onPaste: (v: string) => void }) {
  const count = Array.from(paste).length;
  return (
    <section aria-labelledby="setup-paste-h" className="card space-y-2 p-4" data-testid="setup-paste">
      <div className="flex flex-wrap items-center gap-2">
        <h3 id="setup-paste-h" className="text-[14px] font-semibold">
          文章を貼り付ける
        </h3>
        <Tag tone="green">使えます</Tag>
      </div>
      <p className="text-[13px] text-soft">お店の紹介文・メニューの説明・お知らせなど、ホームページに載せたい内容を貼ってください。</p>
      <textarea
        aria-labelledby="setup-paste-h"
        aria-describedby="setup-paste-help"
        value={paste}
        rows={6}
        onChange={(e) => onPaste(clipText(e.target.value, SETUP_PASTE_MAX))}
        className="field min-h-32 text-[14px]"
        data-testid="setup-paste-input"
      />
      <p id="setup-paste-help" className="text-[12px] text-soft">
        <span className="tabular-nums" data-testid="setup-paste-count">
          {count.toLocaleString("ja-JP")} / {SETUP_PASTE_MAX.toLocaleString("ja-JP")}
        </span>{" "}
        文字。貼った内容は、この画面を閉じても残ります(この端末の中だけ)。
      </p>
    </section>
  );
}

/** カード「Instagram から選ぶ」: 接続済みなら投稿の一覧(6 件まで選べる)、未設定なら案内 */
export function InstagramCard({ ig, link, selected, onToggle }: { ig: SetupIg; link: { href: string; label: string }; selected: string[]; onToggle: (id: string) => void }) {
  const full = selected.length >= SETUP_POSTS_MAX;
  return (
    <section aria-labelledby="setup-ig-h" className="card space-y-2 p-4" data-testid="setup-instagram">
      <div className="flex flex-wrap items-center gap-2">
        <h3 id="setup-ig-h" className="text-[14px] font-semibold">
          Instagram から選ぶ
        </h3>
        {ig ? <Tag tone="green">接続済み</Tag> : <Tag tone="neutral">未接続</Tag>}
      </div>
      {ig === null ? (
        <div className="space-y-2" data-testid="ig-unset">
          <p className="text-[14px]">Instagram 連携が未設定です</p>
          <p>
            <a href={link.href} className={`${BTN_SECONDARY} inline-flex`}>
              {link.label}
            </a>
          </p>
          <p className="text-[12px] text-soft">戻っても、ここまでの入力は残ります</p>
        </div>
      ) : ig.posts.length === 0 ? (
        <p className="text-[13px] text-soft" data-testid="ig-none">
          取り込んだ投稿がまだありません。
        </p>
      ) : (
        <>
          <p className="text-[13px] text-soft">AI に渡すのは、選んだ投稿の文章だけです(写真は渡しません)。最大 {SETUP_POSTS_MAX} 件までです。</p>
          <ul className="grid grid-cols-3 gap-2 md:grid-cols-6" data-testid="ig-grid">
            {ig.posts.map((p, i) => {
              const on = selected.includes(p.id);
              return (
                <li key={p.id}>
                  <label className={`relative block aspect-square min-h-11 min-w-11 overflow-hidden rounded-lg border-2 ${on ? "border-primary" : "border-border"} ${!on && full ? "opacity-50" : "cursor-pointer"}`}>
                    <input type="checkbox" className="peer sr-only scroll-mb-64" checked={on} disabled={!on && full} onChange={() => onToggle(p.id)} aria-label={`投稿 ${i + 1}${p.alt ? `: ${p.alt}` : p.video ? "(動画)" : ""}`} data-post={p.id} />
                    {p.src ? (
                      // eslint-disable-next-line @next/next/no-img-element -- 取り込んだ写真を、そのまま小さく見せる
                      <img src={p.src} alt="" loading="lazy" className="size-full object-cover" />
                    ) : (
                      <span className="grid size-full place-items-center bg-muted text-[12px] font-semibold text-soft" data-placeholder="video">
                        {p.video ? "リール" : "投稿"}
                      </span>
                    )}
                    <span aria-hidden className={`absolute top-1 right-1 grid size-6 place-items-center rounded-full border-2 border-white ${on ? "bg-primary text-primary-foreground" : "bg-black/40 text-transparent"}`}>
                      <CheckIcon className="size-3.5" />
                    </span>
                    <span className="pointer-events-none absolute inset-0 rounded-md peer-focus-visible:shadow-[inset_0_0_0_3px_var(--ring)]" aria-hidden />
                  </label>
                </li>
              );
            })}
          </ul>
          <p className="text-[13px] text-soft" role="status" data-testid="ig-count">
            <span className="tabular-nums">
              {selected.length} / {SETUP_POSTS_MAX}
            </span>{" "}
            件を選んでいます{full ? "。6 件まで選べます" : ""}
          </p>
        </>
      )}
    </section>
  );
}

/** 「AI に渡す内容を見る」: 実際に渡す材料と同じ並び(materialBlocks)で、そのまま見せる */
export function MaterialDetails({ material }: { material: SetupMaterial }) {
  return (
    <details className="group card p-4" data-testid="setup-ai-material">
      <summary className={`flex min-h-11 cursor-pointer items-center justify-between gap-3 text-[14px] font-semibold ${FOCUS_RING}`}>
        <span>AI に渡す内容を見る</span>
        {/* 開く・閉じるの手がかり(三角の印は、ブラウザの既定の印が消えているので、文字で出す) */}
        <span aria-hidden className="shrink-0 text-[13px] font-normal text-soft" data-testid="setup-ai-material-toggle">
          <span className="group-open:hidden">開く ▾</span>
          <span className="hidden group-open:inline">閉じる ▴</span>
        </span>
      </summary>
      <div className="mt-2 space-y-3">
        {materialBlocks(material).map((b) => (
          <div key={b.id} data-block={b.id}>
            <h4 className="text-[13px] font-semibold">{b.title}</h4>
            <p className="mt-1 text-[13px] leading-relaxed break-words whitespace-pre-wrap text-soft">{b.text}</p>
          </div>
        ))}
      </div>
    </details>
  );
}

/**
 * AI の下書きの文を捨てて見本の文に戻す前の確かめ(手順 2 の下の帯・失敗の画面・待つ画面で、同じ部品を使う)。
 * 開いたら、まず「やめる」(何も変えない側)にフォーカスする。「やめる」と Escape は onNo(開いた人が、押したボタンへフォーカスを戻す)
 */
export function ResetConfirm({ busy, onYes, onNo }: { busy: boolean; onYes: () => void; onNo: () => void }) {
  const no = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    no.current?.focus();
  }, []);
  return (
    <div
      role="group"
      aria-label="見本の文に戻す確かめ"
      className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-1"
      data-testid="ai-reset-confirm"
      onKeyDown={(e) => {
        if (e.key !== "Escape") return;
        e.stopPropagation();
        onNo();
      }}
    >
      <p className="text-[13px]">AI で作った下書きの文を捨てて、見本の文に戻します。</p>
      <span className="flex items-center gap-2">
        <button type="button" disabled={busy} onClick={onYes} className={`btn-secondary h-11! px-4! text-[13px]! ${FOCUS_RING}`} data-testid="ai-reset-yes">
          戻す
        </button>
        <button ref={no} type="button" onClick={onNo} className={`btn-secondary h-11! px-4! text-[13px]! ${FOCUS_RING}`} data-testid="ai-reset-no">
          やめる
        </button>
      </span>
    </div>
  );
}

/** 待っている画面(手順 3「下書きを作る」)。進み具合の数字・時間は出さない。slow = 30 秒を過ぎた / committing = 答えを保存している最中(やめられない) */
export function WaitingView({ slow, committing, hasMark, busy, onCancel, onSample }: { slow: boolean; committing: boolean; hasMark: boolean; busy: boolean; onCancel: () => void; onSample: () => void }) {
  const head = useFocusOnMount<HTMLHeadingElement>();
  // AI の下書きがあるとき、「見本の文のまま作る」は確かめを通す。確かめを開いただけでは待つのをやめない。保存が始まったら閉じる(「戻す」は働かない)
  const [asking, setAsking] = useState(false);
  const sampleBtn = useRef<HTMLButtonElement>(null);
  const confirming = asking && !committing;
  return (
    <section className="card space-y-4 p-5" data-testid="ai-waiting">
      <div role="status" aria-live="polite" className="space-y-2">
        <h2 ref={head} tabIndex={-1} className="text-[16px] font-semibold outline-none">
          AI が下書きを作っています
        </h2>
        <p className="text-[14px] leading-relaxed text-soft">渡した材料から、ページの文章を作っています。このまま、画面を開いたままお待ちください。</p>
        {committing && (
          <p className="text-[14px] leading-relaxed" data-testid="ai-committing">
            答えを受け取りました。下書きを保存しています。保存の途中では、やめられません。
          </p>
        )}
        {slow && !committing && (
          <p className="text-[14px] leading-relaxed" data-testid="ai-slow">
            時間がかかっています。もう少しお待ちいただくか、「やめる(何も保存しません)」で材料の画面へ戻るか、「見本の文のまま作る」を押してください。
          </p>
        )}
      </div>
      <div role="progressbar" aria-label="下書きを作っています" aria-busy="true" className="h-1.5 overflow-hidden rounded-full bg-muted">
        <div className="lp-progress size-full" />
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={onCancel} disabled={committing} aria-disabled={committing} className={BTN_SECONDARY} data-testid="ai-cancel">
          {committing ? "保存しています" : "やめる(何も保存しません)"}
        </button>
        {slow && !committing && (
          <button ref={sampleBtn} type="button" onClick={hasMark ? () => setAsking(true) : onSample} className={BTN_SECONDARY} data-testid="ai-sample-slow">
            見本の文のまま作る
          </button>
        )}
      </div>
      {hasMark && confirming && (
        <ResetConfirm
          busy={busy}
          onYes={onSample}
          onNo={() => {
            setAsking(false);
            requestAnimationFrame(() => sampleBtn.current?.focus());
          }}
        />
      )}
    </section>
  );
}

/**
 * 画面だけで出す失敗
 * unsure  = 保存の返事が来ないまま 90 秒を過ぎ、保存できたかどうかの確かめも付かなかった
 * pending = 90 秒で待つのをやめた(前の操作の返事がまだ来ていない。「もう一度試す」は、その後ろに並んでしまう)
 */
export type ViewFail = SetupAiFail | "unsure" | "pending";

type FailCopy = { title: string; text: string; actions: ("retry" | "sample" | "back" | "dropPosts" | "reload" | "editor")[] };

const FAIL_COPY: Record<ViewFail, FailCopy> = {
  comm: { title: "つながりませんでした", text: "もう一度試すか、材料なしで進めます。", actions: ["retry", "sample"] },
  limit: { title: "今月の AI の回数を使い切りました", text: "来月まで AI は使えません。見本の文に、店舗情報だけを入れて作れます。", actions: ["sample"] },
  off: { title: "AI は使えない設定です", text: "見本の文のまま作れます。", actions: ["sample"] },
  empty: { title: "材料から、使える内容を読み取れませんでした", text: "文章を足すか、文章を貼らずに進めてください。空の項目は、あとで入れる印がつきます。", actions: ["back", "sample"] },
  posts: { title: "読み込めませんでした", text: "その取り込み元だけを外して、続けられます。貼り付けた文章は使います。", actions: ["dropPosts", "sample"] },
  shape: { title: "下書きを作れませんでした", text: "見本の文のまま作るか、材料を見直してください。", actions: ["sample", "back"] },
  conflict: { title: "ページが変わっています", text: "別の画面で、このページが変わりました。画面を読み込み直してください。", actions: ["reload"] },
  missing: { title: "このページは削除されています", text: "かんたん開設の一覧からやり直してください。", actions: ["reload"] },
  notSetup: { title: "かんたん開設の途中ではありません", text: "このページは、編集画面で開いてください。", actions: ["editor"] },
  unsure: { title: "保存できたか、確かめられませんでした", text: "保存できたかどうかを確かめられませんでした。画面を読み込み直して、下書きを確かめてください。", actions: ["reload"] },
  pending: { title: "つながりませんでした", text: "前の操作の返事が、まだ届いていません。画面を読み込み直してから、もう一度お試しください。貼り付けた文章と、選んだ投稿は残ります。", actions: ["reload"] },
  denied: { title: "このページは編集できません", text: "編集できる権限があるか、確かめてください。", actions: ["reload"] },
};

/** 失敗の画面。ページは何も変わっていない。生のエラー文は出さない(決まった文だけ) */
export function FailureView({
  fail,
  onRetry,
  onSample,
  onBack,
  onDropPosts,
  editorHref,
  busy,
  hasMark,
  children,
}: {
  fail: ViewFail;
  onRetry: () => void;
  onSample: () => void;
  onBack: () => void;
  onDropPosts: () => void;
  editorHref: string;
  busy: boolean;
  /** AI の下書きが入っている(「見本の文のまま作る」は、捨てる前に確かめる) */
  hasMark: boolean;
  children?: ReactNode;
}) {
  const head = useFocusOnMount<HTMLHeadingElement>();
  const [asking, setAsking] = useState(false);
  const sampleBtn = useRef<HTMLButtonElement>(null);
  const c = FAIL_COPY[fail];
  const primary = c.actions[0];
  const btn = (a: FailCopy["actions"][number]) => {
    const cls = a === primary ? BTN_PRIMARY : BTN_SECONDARY;
    switch (a) {
      case "retry":
        return (
          <button key={a} type="button" onClick={onRetry} disabled={busy} className={cls} data-action="retry">
            もう一度試す
          </button>
        );
      case "sample":
        return (
          <button key={a} ref={sampleBtn} type="button" onClick={hasMark ? () => setAsking(true) : onSample} disabled={busy} className={cls} data-action="sample">
            見本の文のまま作る
          </button>
        );
      case "back":
        return (
          <button key={a} type="button" onClick={onBack} disabled={busy} className={cls} data-action="back">
            材料に戻る
          </button>
        );
      case "dropPosts":
        return (
          <button key={a} type="button" onClick={onDropPosts} disabled={busy} className={cls} data-action="drop-posts">
            取り込み元を外して続ける
          </button>
        );
      case "reload":
        return (
          <button key={a} type="button" onClick={() => window.location.reload()} className={cls} data-action="reload">
            {fail === "unsure" || fail === "pending" ? "読み込み直す" : "画面を読み込み直す"}
          </button>
        );
      case "editor":
        return (
          <a key={a} href={editorHref} className={`${cls} inline-flex`} data-action="editor">
            編集画面で開く
          </a>
        );
    }
  };
  return (
    <section className="space-y-3" data-testid="ai-failure" data-fail={fail}>
      <p role="alert" className="banner-warning">
        {fail === "unsure" ? "AI の下書きを保存できたかどうか、はっきりしません。" : "うまくいきませんでした。入力した材料は、このまま残っています。"}
      </p>
      <div className="card space-y-3 p-5">
        <h2 ref={head} tabIndex={-1} className="text-[16px] font-semibold outline-none" data-testid="ai-failure-title">
          {c.title}
        </h2>
        <p className="text-[14px] leading-relaxed text-soft">{c.text}</p>
        {children}
        <div className="flex flex-wrap gap-2">{c.actions.map(btn)}</div>
        {hasMark && asking && c.actions.includes("sample") && (
          <ResetConfirm
            busy={busy}
            onYes={onSample}
            onNo={() => {
              setAsking(false);
              requestAnimationFrame(() => sampleBtn.current?.focus());
            }}
          />
        )}
      </div>
    </section>
  );
}
