"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronLeft } from "@/lp/host/ui";
import { uploadLpPhoto, IMAGE_ACCEPT } from "@/lp/editor/fields";
import { FOCUS_RING } from "@/lp/editor/modal";
import { setupPhotoCap } from "@/lp/core/setup";
import { clipText, composeMaterial, SETUP_GIVEUP_MS, SETUP_PASTE_MAX, SETUP_POSTS_MAX, SETUP_SLOW_MS, type SetupMaterial } from "@/lp/core/setup-ai";
import { addSetupPhotos, removeSetupPhoto } from "./actions";
import { applySetupAi, askSetupAi, resetSetupToSample, type SetupAiChecked } from "./ai-actions";
import { AiNote, FailureView, InstagramCard, MaterialDetails, PasteCard, ResetConfirm, WaitingView, type SetupIg, type ViewFail } from "./ai-panels";
import { SetupStepper } from "./stepper";

/** AI を使える手順 2(P11b)に必要なもの。無ければ、これまでの手順 2(P11a) */
export type SetupAiProps = {
  /** 今月の残り回数(null = 上限なし) */
  remaining: number | null;
  /** すでに AI の下書きが入っているか(もう一度作る・見本の文のまま作るときに、入れ替わる) */
  hasMark: boolean;
  /** 店舗情報・メニュー(「AI に渡す内容を見る」に出す。サーバーが読んだもの) */
  base: Pick<SetupMaterial, "shop" | "menus">;
  ig: SetupIg;
  igLink: { href: string; label: string };
  /** 設定 → AI 連携を開けるか(オーナーだけ) */
  owner: boolean;
};

/** 幅 640 未満の固定の帯で、補助の操作を、ボタンではなく文字リンクの見た目にする(高さ 44 は変えない) */
const TEXT_LINK = "max-sm:min-w-0 max-sm:grow max-sm:basis-0 max-sm:justify-start max-sm:bg-transparent max-sm:px-1! max-sm:text-left max-sm:leading-tight max-sm:whitespace-normal max-sm:shadow-none max-sm:underline max-sm:hover:bg-transparent";

/** この端末に残す入力(貼った文章と、選んだ投稿の ID だけ。ほかのページの入力は読まない) */
export const setupStorageKey = (pageId: number) => `lp-setup:${pageId}`;
type Run = {
  /** やめた・待つのをやめた(あとから答えが来ても、書く操作は呼ばない) */
  cancelled: boolean;
  /** 答えを書く操作を呼んでいる */
  committing: boolean;
  /** 聞いたときに受け取った「回の印」(書く操作へ進むとき入る。90 秒の「保存できたか」の確かめに付ける) */
  run: string;
  /** 画面を離れた */
  gone: boolean;
  /** 90 秒を過ぎた(書く操作の返事を待たずに、画面は結果を決めた) */
  gaveUp: boolean;
  /** 画面が、失敗(または、保存できていた)と決めた */
  decided: boolean;
  /** 手順 4 へ進んだ */
  pushed: boolean;
  timers: ReturnType<typeof setTimeout>[];
};
type Saved = { paste: string; posts: string[] };
/** 書けたかどうかを読む(何も書かない GET)。10 秒で読めない・形が違うときは null */
async function readApplied(pageId: number, base: string, run: string): Promise<SetupAiChecked | null> {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 10_000);
  try {
    const res = await fetch(`/admin/lp/setup/${pageId}/saved?base=${encodeURIComponent(base)}&run=${encodeURIComponent(run)}`, { cache: "no-store", signal: ctl.signal });
    if (!res.ok) return null;
    const j = (await res.json()) as unknown;
    if (typeof j === "object" && j !== null && (("ok" in j && typeof (j as { saved?: unknown }).saved === "boolean") || "fail" in j)) return j as SetupAiChecked;
    return null;
  } catch {
    return null;
  } finally {
    clearTimeout(t);
  }
}

function readSaved(pageId: number): Saved | null {
  try {
    const v = JSON.parse(window.localStorage.getItem(setupStorageKey(pageId)) ?? "null") as unknown;
    if (!v || typeof v !== "object") return null;
    const o = v as { paste?: unknown; posts?: unknown };
    return { paste: typeof o.paste === "string" ? clipText(o.paste, SETUP_PASTE_MAX) : "", posts: Array.isArray(o.posts) ? o.posts.filter((x): x is string => typeof x === "string") : [] };
  } catch {
    return null;
  }
}

/**
 * 手順 2 の中(店舗情報の表の下)。写真(あれば)を、見本の最初のギャラリーへ足す・外す。写真は、お店から受け取ったものだけ。
 * 保存のたびに、画面が持つ updatedAt を添える(ほかで先に変わっていたら、上書きせずに読み込み直しを案内)
 */
export function SetupMaterials({ pageId, initialBase, initialPhotos, hasGallery, children, backHref, nextHref, ai }: { pageId: number; initialBase: string; initialPhotos: string[]; hasGallery: boolean; children?: ReactNode; backHref: string; nextHref: string; ai?: SetupAiProps }) {
  const cap = setupPhotoCap();
  const input = useRef<HTMLInputElement>(null);
  const [photos, setPhotos] = useState(initialPhotos);
  const [base, setBase] = useState(initialBase);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [conflict, setConflict] = useState(false);
  const room = Math.max(0, cap - photos.length);
  const router = useRouter();

  // ---- AI(P11b) ----
  const [paste, setPaste] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [view, setView] = useState<"form" | "wait" | "fail">("form");
  const [fail, setFail] = useState<ViewFail>("comm");
  const [confirmReset, setConfirmReset] = useState(false);
  const resetBtn = useRef<HTMLButtonElement>(null);
  const [slow, setSlow] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [moving, setMoving] = useState(false);
  /** いま待っている 1 回分。二重に押しても 2 回は呼ばない / cancelled = やめた・90 秒を過ぎた(あとから答えが来ても、使わない) */
  const run = useRef<Run | null>(null);
  /** この画面から呼んで、まだ返事が来ていないサーバーの操作(聞く・書く・見本に戻す)。Server Action は 1 つずつしか流れないので、次の「聞く」は、これが済むのを待ってから呼ぶ */
  const inflight = useRef(new Set<Promise<unknown>>());
  const igIds = ai?.ig ? ai.ig.posts.map((p) => p.id) : null;

  // この端末に残した入力を戻す(最初の 1 回だけ。サーバーの描画と食い違わないよう、描いたあとに読む。いまの取り込みに無い投稿は外す)
  useEffect(() => {
    if (!ai) return;
    const saved = readSaved(pageId);
    if (saved) {
      /* eslint-disable react-hooks/set-state-in-effect */
      setPaste(saved.paste);
      setSelected(saved.posts.filter((id) => igIds?.includes(id)).slice(0, SETUP_POSTS_MAX));
    }
    setLoaded(true);
    /* eslint-enable react-hooks/set-state-in-effect */
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 最初の 1 回だけ
  }, []);
  useEffect(() => {
    if (!ai || !loaded) return;
    try {
      if (!paste && selected.length === 0) window.localStorage.removeItem(setupStorageKey(pageId));
      else window.localStorage.setItem(setupStorageKey(pageId), JSON.stringify({ paste, posts: selected } satisfies Saved));
    } catch {
      // 保存できない端末でも、入力はこの画面の中では使える
    }
  }, [ai, loaded, paste, selected, pageId]);
  // 待っている間は、画面を閉じる・離れるときに確かめる
  useEffect(() => {
    if (view !== "wait") return;
    const h = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [view]);
  useEffect(
    () => () => {
      // 画面を離れたら、待つのをやめる(答えが来ても、ページは書かない)
      const r = run.current;
      if (r) {
        r.cancelled = true;
        r.gone = true;
        r.timers.forEach(clearTimeout);
      }
    },
    [],
  );

  const posts = ai?.ig?.posts ?? [];
  const chosen = selected.flatMap((id) => posts.filter((p) => p.id === id));
  const material = ai ? composeMaterial(ai.base, { paste, posts: chosen.map((p) => ({ id: p.id, text: p.caption })) }) : null;

  function toggle(id: string) {
    setSelected((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : cur.length >= SETUP_POSTS_MAX ? cur : [...cur, id]));
  }

  /** サーバーの操作を呼んだら、返事が来るまで inflight に入れておく(返事が失敗でも、済んだ扱い) */
  function track<T>(p: Promise<T>): Promise<T> {
    const done: Promise<unknown> = p.then(
      () => undefined,
      () => undefined,
    ).finally(() => inflight.current.delete(done));
    inflight.current.add(done);
    return p;
  }

  function stop(r: Run) {
    r.cancelled = true;
    r.timers.forEach(clearTimeout);
    if (run.current === r) run.current = null;
  }

  /** 手順 4 へ進む(1 回だけ。画面を離れていたら、何もしない) */
  function go(r: Run) {
    if (r.pushed || r.gone) return;
    r.pushed = true;
    router.push(nextHref);
  }

  /**
   * 90 秒を過ぎた。まだ聞いている最中なら、失敗の画面へ。書いている最中(返事が来ていない)なら、書けたかどうかを読んで確かめる:
   * 書けていれば手順 4 へ / 書けていなければ失敗 / 確かめもできなければ「保存できたか分からない」画面。
   * 待つのをやめた失敗の画面(聞いている最中・書けていない)は、前の操作の返事がまだ来ていないので、「もう一度試す」「見本の文のまま作る」は出さず、読み込み直しだけを案内する(pending)
   */
  async function giveUp(r: Run, base0: string) {
    if (r.cancelled || r.gone || r.decided) return;
    r.gaveUp = true;
    if (!r.committing) {
      stop(r);
      setFail("pending");
      setView("fail");
      return;
    }
    // Server Action は 1 つずつしか流れない(返事の来ない書く操作の後ろに並んでしまう)ので、確かめは普通の GET で読む
    const res = await readApplied(pageId, base0, r.run);
    if (r.gone || r.decided || r.pushed) return;
    r.decided = true;
    if (res && "ok" in res && res.saved) return go(r);
    if (run.current === r) run.current = null;
    setFail(res && "ok" in res ? "pending" : "unsure");
    setView("fail");
  }

  /** AI に聞く → 答えを 1 回だけ書く。「やめる」・失敗のときは、書く操作を呼ばない(ページは変わらない)。90 秒は、聞く + 書くの全体 */
  async function create(opts?: { dropPosts?: boolean }) {
    if (!ai || run.current || moving) return;
    const postIds = opts?.dropPosts ? [] : selected;
    if (opts?.dropPosts) setSelected([]);
    const r: Run = { cancelled: false, committing: false, run: "", gone: false, gaveUp: false, decided: false, pushed: false, timers: [] };
    run.current = r;
    const base0 = base;
    setView("wait");
    setSlow(false);
    setCommitting(false);
    const slowTimer = setTimeout(() => setSlow(true), SETUP_SLOW_MS);
    r.timers.push(slowTimer, setTimeout(() => void giveUp(r, base0), SETUP_GIVEUP_MS));
    const input = { base, paste, postIds };
    // 前の操作の返事がまだ来ていないときは、それを待ってから聞く(待つ間に、やめた・90 秒を過ぎた・画面を離れた回は、聞かずに終わる。聞くと、回数を使うだけになる)
    if (inflight.current.size > 0) {
      await Promise.all([...inflight.current]);
      if (r.cancelled || r.gone || r.gaveUp) return;
    }
    const asked = await track(askSetupAi(pageId, input)).catch(() => ({ fail: "comm" }) as const);
    if (r.cancelled) {
      router.refresh(); // 答えは使わない。ただし、回数は数えてあるので、残りを読み直す
      return;
    }
    if ("fail" in asked) {
      stop(r);
      setFail(asked.fail);
      setView("fail");
      return;
    }
    // 書く操作へ。90 秒の時計は止めない(聞く + 書くの全体で 90 秒)
    r.run = asked.run;
    r.committing = true;
    clearTimeout(slowTimer);
    setSlow(false);
    setCommitting(true);
    const applied = await track(applySetupAi(pageId, { ...input, answer: asked.answer, proof: asked.proof })).catch(() => ({ fail: "comm" }) as const);
    r.timers.forEach(clearTimeout);
    if (run.current === r) run.current = null;
    if ("ok" in applied) {
      // 90 秒のあとに書けていた場合も、失敗の画面から手順 4 へ進む(書けているのに、失敗と見せ続けない)
      setBase(applied.updatedAt);
      r.decided = true;
      return go(r);
    }
    if (r.gone || r.decided) return; // 90 秒の確かめで、すでに画面が決めている
    r.decided = true;
    setFail(applied.fail);
    setView("fail");
  }

  function cancel() {
    if (run.current?.committing) return; // 保存している最中は、やめられない
    if (run.current) stop(run.current);
    setView("form");
    router.refresh();
  }

  function backToForm() {
    setView("form");
    router.refresh();
  }

  /** 「見本の文のまま作る」: 待っている最中なら、やめてから進む。AI の下書きが入っているときは、見本から作り直す(目印も外す) */
  async function goSample() {
    if (!ai || moving || run.current?.committing) return;
    if (run.current) stop(run.current);
    setConfirmReset(false);
    setMoving(true);
    if (ai.hasMark) {
      const res = await track(resetSetupToSample(pageId, base)).catch(() => ({ fail: "comm" }) as const);
      if ("fail" in res) {
        setMoving(false);
        setFail(res.fail);
        setView("fail");
        return;
      }
      setBase(res.updatedAt);
    }
    router.push(nextHref);
  }

  async function onFiles(list: FileList | null) {
    // 選ばれた枚数は、欄を空にする前に控える(Chromium では、欄を空にすると、受け取った FileList も空になる)
    const selected = list ? Array.from(list) : [];
    const files = selected.slice(0, room);
    const skipped = selected.length - files.length;
    if (input.current) input.current.value = "";
    if (files.length === 0 || busy) return;
    setBusy(true);
    setErrors(skipped > 0 ? [`写真は ${cap} 枚までです。${skipped} 枚は入れていません`] : []);
    try {
      const urls: string[] = [];
      const failed: string[] = [];
      for (const f of files) {
        const r = await uploadLpPhoto(pageId, f);
        if ("error" in r) failed.push(r.error);
        else urls.push(r.url);
      }
      if (urls.length > 0) {
        const r = await addSetupPhotos(pageId, base, urls).catch(() => ({ error: "通信がうまくいかず、保存できませんでした。もう一度お試しください" }) as const);
        if ("ok" in r) {
          setPhotos(r.photos);
          setBase(r.updatedAt);
        } else {
          failed.push(r.error);
          if ("conflict" in r && r.conflict) setConflict(true);
        }
      }
      setErrors((prev) => [...prev, ...failed]);
    } finally {
      setBusy(false);
    }
  }

  async function onRemove(url: string) {
    if (busy) return;
    setBusy(true);
    setErrors([]);
    try {
      const r = await removeSetupPhoto(pageId, base, url).catch(() => ({ error: "通信がうまくいかず、保存できませんでした。もう一度お試しください" }) as const);
      if ("ok" in r) {
        setPhotos(r.photos);
        setBase(r.updatedAt);
      } else {
        setErrors([r.error]);
        if ("conflict" in r && r.conflict) setConflict(true);
      }
    } finally {
      setBusy(false);
    }
  }

  if (ai && view !== "form") {
    return (
      <div className="space-y-4">
        <SetupStepper current={3} ai />
        {view === "wait" ? (
          <WaitingView slow={slow} committing={committing} hasMark={ai.hasMark} busy={moving} onCancel={cancel} onSample={goSample} />
        ) : (
          <FailureView fail={fail} busy={moving} hasMark={ai.hasMark} onRetry={() => create()} onSample={goSample} onBack={backToForm} onDropPosts={() => create({ dropPosts: true })} editorHref={`/admin/lp-editor/${pageId}`}>
            {fail === "off" &&
              (ai.owner ? (
                <p>
                  <Link href="/admin/settings/ai" className={`inline-flex min-h-11 items-center text-accent underline ${FOCUS_RING}`} data-testid="ai-off-settings-link">
                    AI 連携の設定を開く
                  </Link>
                </p>
              ) : (
                <p className="text-[14px] leading-relaxed text-soft" data-testid="ai-off-ask-owner">
                  オーナーに、AI 連携の設定を頼んでください。
                </p>
              ))}
          </FailureView>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {ai && material && (
        <>
          <SetupStepper current={2} ai />
          <h2 className="text-[16px] font-semibold">材料を集める</h2>
          <AiNote remaining={ai.remaining} />
          <PasteCard paste={paste} onPaste={setPaste} />
          <InstagramCard ig={ai.ig} link={ai.igLink} selected={selected} onToggle={toggle} />
          <MaterialDetails material={material} />
        </>
      )}
      {children}

      <section aria-labelledby="setup-photos-h" className="card space-y-3 p-4" data-testid="setup-photos">
        <h3 id="setup-photos-h" className="text-[14px] font-semibold">
          写真(あれば)
        </h3>
        {hasGallery ? (
          <>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <button type="button" disabled={busy || room === 0 || conflict} onClick={() => input.current?.click()} className={`btn-secondary h-11! px-4! text-[14px]! ${FOCUS_RING}`}>
                {busy ? "保存しています…" : "写真を追加"}
              </button>
              <p className="text-[13px] text-soft" data-testid="photo-count">
                <span className="tabular-nums">
                  {photos.length} / {cap}
                </span>{" "}
                枚。お店から受け取った写真だけを入れます
                {room === 0 && (
                  <>
                    。<span data-testid="photo-full">写真は {cap} 枚までです</span>
                  </>
                )}
              </p>
              <input ref={input} type="file" accept={IMAGE_ACCEPT} multiple className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => onFiles(e.target.files)} data-testid="photo-input" />
            </div>
            {errors.length > 0 && (
              <ul role="alert" className="banner-warning space-y-1" data-testid="photo-errors">
                {errors.map((e, i) => (
                  <li key={i}>{e}</li>
                ))}
              </ul>
            )}
            {photos.length > 0 && (
              <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5" data-testid="photo-list">
                {photos.map((u, i) => (
                  <li key={u} className="space-y-1.5">
                    {/* eslint-disable-next-line @next/next/no-img-element -- 保存した写真を、そのまま小さく見せる */}
                    <img src={u} alt={`追加した写真 ${i + 1}`} className="aspect-[4/3] w-full rounded-lg border border-border object-cover" />
                    <button type="button" disabled={busy || conflict} onClick={() => onRemove(u)} aria-label={`写真 ${i + 1} を外す`} className={`btn-secondary h-11! w-full px-3! text-[13px]! ${FOCUS_RING}`}>
                      外す
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <p className="text-[12px] text-soft">写真は、見本のいちばん上のギャラリーに並びます。順番や説明は、編集画面で直せます。</p>
          </>
        ) : (
          <p className="text-[13px] text-soft" data-testid="no-gallery">
            この見本には、写真を並べる場所がありません。写真は、編集画面で入れられます。
          </p>
        )}
        {conflict && (
          <p role="alert" className="banner-warning">
            {/* 同じ URL への Link では文書が変わらないので、ページを読み込み直す(最新の写真と更新時刻で、操作できる状態に戻る) */}
            <button type="button" onClick={() => window.location.reload()} className={`min-h-11 underline ${FOCUS_RING}`} data-testid="photo-reload">
              画面を読み込み直す
            </button>
          </p>
        )}
      </section>

      {/* 操作バー: 画面の下に貼りつく(sticky) */}
      <div className="sticky bottom-0 z-20 -mx-4 mt-6 border-t border-border bg-card px-4 pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_16px_rgb(0_0_0/0.06)] lg:-mx-6 lg:px-6">
        {ai?.hasMark && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-0 pt-2 max-sm:justify-between max-sm:pt-0" data-testid="ai-replace-note">
            <p className="text-[13px] text-soft max-sm:text-[12px]">
              <span className="max-sm:hidden">もう一度作ると、いまの下書きの文は入れ替わります{ai.remaining === null ? "" : "(今月の回数を 1 回使います)"}</span>
              <span className="sm:hidden">もう一度作ると、文が入れ替わります</span>
            </p>
            {!confirmReset && (
              <button
                ref={resetBtn}
                type="button"
                disabled={busy || moving || conflict}
                onClick={() => setConfirmReset(true)} // 確かめの中で、まず「やめる」(何も変えない側)にフォーカスが入る
                className={`min-h-11 text-[13px] text-soft underline ${FOCUS_RING}`}
                data-testid="ai-reset"
              >
                見本の文に戻す
              </button>
            )}
          </div>
        )}
        {ai?.hasMark && confirmReset && (
          <ResetConfirm
            busy={moving}
            onYes={goSample}
            onNo={() => {
              setConfirmReset(false);
              requestAnimationFrame(() => resetBtn.current?.focus());
            }}
          />
        )}
        <div className="flex min-h-16 flex-wrap items-center justify-between gap-x-3 gap-y-2 py-2 max-sm:min-h-0 max-sm:gap-x-2 max-sm:gap-y-1">
          {/* 幅 640 未満は、44×44 の矢印だけ(読み上げには「種類と雰囲気に戻る」) */}
          <Link href={backHref} className={`btn-secondary h-11! px-4! text-[14px]! max-sm:w-11 max-sm:shrink-0 max-sm:px-0! ${FOCUS_RING}`}>
            <span className="max-sm:sr-only">種類と雰囲気に戻る</span>
            <ChevronLeft aria-hidden className="size-4 sm:hidden" />
          </Link>
          {ai ? (
            <span className="flex flex-wrap items-center gap-2 max-sm:contents">
              {ai.hasMark ? (
                busy || moving || conflict ? (
                  <span aria-disabled="true" className={`btn-secondary h-11! px-4! text-[14px]! opacity-50 ${TEXT_LINK}`} data-testid="ai-keep">
                    いまの下書きのまま進む
                  </span>
                ) : (
                  <Link href={nextHref} className={`btn-secondary h-11! px-4! text-[14px]! ${TEXT_LINK} ${FOCUS_RING}`} data-testid="ai-keep">
                    いまの下書きのまま進む
                  </Link>
                )
              ) : (
                <button type="button" disabled={busy || moving || conflict} onClick={goSample} className={`btn-secondary h-11! px-4! text-[14px]! ${TEXT_LINK} ${FOCUS_RING}`} data-testid="ai-skip">
                  材料なしで進む(見本の文のまま作る)
                </button>
              )}
              <button type="button" disabled={busy || moving || conflict} onClick={() => create()} className={`btn-primary h-11! px-5! text-[14px]! ${ai.hasMark ? "max-sm:shrink-0" : "max-sm:grow max-sm:basis-full"} ${FOCUS_RING}`} data-testid="ai-create">
                下書きを作る
              </button>
            </span>
          ) : busy ? (
            <span aria-disabled="true" className="btn-primary h-11! px-5! text-[14px]! opacity-50 max-sm:grow">
              次へ(下書きを確かめる)
            </span>
          ) : (
            <Link href={nextHref} className={`btn-primary h-11! px-5! text-[14px]! max-sm:grow ${FOCUS_RING}`}>
              次へ(下書きを確かめる)
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
