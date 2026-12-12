"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { uploadLpPhoto, IMAGE_ACCEPT } from "@/lp/editor/fields";
import { FOCUS_RING } from "@/lp/editor/modal";
import { setupPhotoCap } from "@/lp/core/setup";
import { clipText, composeMaterial, SETUP_GIVEUP_MS, SETUP_PASTE_MAX, SETUP_POSTS_MAX, SETUP_SLOW_MS, type SetupMaterial } from "@/lp/core/setup-ai";
import { addSetupPhotos, removeSetupPhoto } from "./actions";
import { applySetupAi, askSetupAi, resetSetupToSample, type SetupAiFail } from "./ai-actions";
import { AiNote, FailureView, InstagramCard, MaterialDetails, PasteCard, WaitingView, type SetupIg } from "./ai-panels";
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
};

/** この端末に残す入力(貼った文章と、選んだ投稿の ID だけ。ほかのページの入力は読まない) */
export const setupStorageKey = (pageId: number) => `lp-setup:${pageId}`;
type Run = { cancelled: boolean; committing: boolean; timers: ReturnType<typeof setTimeout>[] };
type Saved = { paste: string; posts: string[] };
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
  const [fail, setFail] = useState<SetupAiFail>("comm");
  const [slow, setSlow] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [moving, setMoving] = useState(false);
  /** いま待っている 1 回分。二重に押しても 2 回は呼ばない / cancelled = やめた・90 秒を過ぎた(あとから答えが来ても、使わない) */
  const run = useRef<Run | null>(null);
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

  function stop(r: Run) {
    r.cancelled = true;
    r.timers.forEach(clearTimeout);
    if (run.current === r) run.current = null;
  }

  /** AI に聞く → 答えを 1 回だけ書く。「やめる」・90 秒・失敗のときは、書く操作を呼ばない(ページは変わらない) */
  async function create(opts?: { dropPosts?: boolean }) {
    if (!ai || run.current || moving) return;
    const postIds = opts?.dropPosts ? [] : selected;
    if (opts?.dropPosts) setSelected([]);
    const r: Run = { cancelled: false, committing: false, timers: [] };
    run.current = r;
    setView("wait");
    setSlow(false);
    setCommitting(false);
    r.timers.push(setTimeout(() => setSlow(true), SETUP_SLOW_MS));
    r.timers.push(
      setTimeout(() => {
        if (r.cancelled || r.committing) return;
        stop(r);
        setFail("comm");
        setView("fail");
      }, SETUP_GIVEUP_MS),
    );
    const input = { base, paste, postIds };
    const asked = await askSetupAi(pageId, input).catch(() => ({ fail: "comm" }) as const);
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
    r.committing = true;
    setCommitting(true);
    r.timers.forEach(clearTimeout);
    const applied = await applySetupAi(pageId, { ...input, answer: asked.answer }).catch(() => ({ fail: "comm" }) as const);
    if (run.current === r) run.current = null;
    if ("fail" in applied) {
      setFail(applied.fail);
      setView("fail");
      return;
    }
    setBase(applied.updatedAt);
    router.push(nextHref);
  }

  function cancel() {
    if (run.current && !run.current.committing) stop(run.current);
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
    setMoving(true);
    if (ai.hasMark) {
      const res = await resetSetupToSample(pageId, base).catch(() => ({ fail: "comm" }) as const);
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
          <WaitingView slow={slow} committing={committing} onCancel={cancel} onSample={goSample} />
        ) : (
          <FailureView fail={fail} busy={moving} onRetry={() => create()} onSample={goSample} onBack={backToForm} onDropPosts={() => create({ dropPosts: true })} editorHref={`/admin/lp-editor/${pageId}`} />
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
              </p>
              <input ref={input} type="file" accept={IMAGE_ACCEPT} multiple className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => onFiles(e.target.files)} data-testid="photo-input" />
            </div>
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
        {errors.length > 0 && (
          <ul role="alert" className="banner-warning space-y-1" data-testid="photo-errors">
            {errors.map((e, i) => (
              <li key={i}>{e}</li>
            ))}
          </ul>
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
          <p className="pt-2 text-[13px] text-soft" data-testid="ai-replace-note">
            もう一度作ると、いまの下書きの文は入れ替わります{ai.remaining === null ? "" : "(今月の回数を 1 回使います)"}
          </p>
        )}
        <div className="flex min-h-16 flex-wrap items-center justify-between gap-x-3 gap-y-2 py-2">
          <Link href={backHref} className={`btn-secondary h-11! px-4! text-[14px]! ${FOCUS_RING}`}>
            種類と雰囲気に戻る
          </Link>
          {ai ? (
            <span className="flex flex-wrap items-center gap-2">
              <button type="button" disabled={busy || moving || conflict} onClick={goSample} className={`btn-secondary h-11! px-4! text-[14px]! ${FOCUS_RING}`} data-testid="ai-skip">
                材料なしで進む(見本の文のまま作る)
              </button>
              <button type="button" disabled={busy || moving || conflict} onClick={() => create()} className={`btn-primary h-11! px-5! text-[14px]! ${FOCUS_RING}`} data-testid="ai-create">
                下書きを作る
              </button>
            </span>
          ) : busy ? (
            <span aria-disabled="true" className="btn-primary h-11! px-5! text-[14px]! opacity-50">
              次へ(下書きを確かめる)
            </span>
          ) : (
            <Link href={nextHref} className={`btn-primary h-11! px-5! text-[14px]! ${FOCUS_RING}`}>
              次へ(下書きを確かめる)
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
