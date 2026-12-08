"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { ChevronLeft, ClockIcon, MonitorIcon, RedoIcon, SmartphoneIcon, Tag, UndoIcon } from "@/lp/host/ui";
import { type LpData, type LpDoc, LP_SECTIONS, type LpSection, type LpSectionType, LP_STATUS_LABELS, lpStatus, newSectionId } from "@/lp/core/doc";
import { sampleLeft } from "@/lp/core/sample";
import { commit, duplicateSection, initHistory, insertSection, moveSection, redo, removeSection, setHidden, undo } from "@/lp/core/edit";
import { createCheckpoint, publishDraft, saveDraft } from "./actions";
import type { AiInfo } from "./ai-panel";
import { Canvas, sampleClass } from "./canvas";
import { SampleBanner, SamplePublishDialog, useGoToNextSample } from "./sample-ui";
import { type EditorOps, FIXED_CTA_ID, HEADER_ID, Sidebar, type Tab } from "./sidebar";
import type { Device } from "./thumb";
import { type LpSiteView, sharedNoticeText } from "@/lp/core/site";

export type EditorPage = { id: number; title: string; updatedAt: string; draft: LpDoc; published: LpDoc | null };

/** 最後の変更からこの時間(ms)たったら下書きに保存する */
const AUTOSAVE_MS = 800;

type Phase = "idle" | "saving" | "error" | "conflict";

export function LpEditor({
  page,
  data,
  canPublish,
  publicUrl,
  ai,
  allowedTypes,
  welcome = false,
  site,
}: {
  page: EditorPage;
  data: LpData;
  canPublish: boolean;
  publicUrl: string;
  ai: AiInfo | null;
  /** このアプリで使えるセクションの種類(追加の画面に出すもの) */
  allowedTypes: LpSectionType[];
  /** 見本から作った直後(?welcome=template): サンプルの文章の案内の帯を出す */
  welcome?: boolean;
  /** サイト共通のナビ・フッター(ページ間のナビのときだけ、ヘッダーとフッターが変わる) */
  site: LpSiteView;
}) {
  const router = useRouter();
  const [hist, setHist] = useState(() => initHistory(page.draft));
  const doc = hist.present;
  const [savedDoc, setSavedDoc] = useState(page.draft); // サーバーに保存済みの内容
  const [published, setPublished] = useState(page.published);
  const [phase, setPhase] = useState<Phase>("idle");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [adding, setAdding] = useState<number | null>(null); // セクションを追加する位置(追加パネルを開いている間)
  const [tab, setTab] = useState<Tab>("design");
  const [device, setDevice] = useState<Device>("pc");
  const [notice, setNotice] = useState<string | null>(null);
  // 公開で共通のヘッダー・ナビ・フッターに切り替わったときのお知らせ(消えるまで残す。「ナビ・フッター」へ行けるボタン付き)
  const [sharedNote, setSharedNote] = useState<string | null>(null);
  const [focusedPart, setFocusedPart] = useState<{ sectionId: string; path: string } | null>(null); // ページ上で最後にクリックした文章
  const [historyOpen, setHistoryOpen] = useState(false);
  const [publishing, startPublish] = useTransition();
  const [confirmingPublish, setConfirmingPublish] = useState(false);
  const [bannerOn, setBannerOn] = useState(false);
  // サンプルのまま残っている文章(いまの内容から数える。書き換えると減る)
  const left = useMemo(() => sampleLeft(doc), [doc]);
  const goNext = useGoToNextSample();

  // 保存の処理(タイマー・非同期)から最新の値を読むための控え
  const version = useRef(page.updatedAt); // サーバーの updatedAt(先に誰かが保存していたら保存しない)
  const docRef = useRef(doc);
  const savedRef = useRef(savedDoc);
  const phaseRef = useRef(phase);
  const inflight = useRef<Promise<void> | null>(null);
  const leaving = useRef(false);
  useEffect(() => {
    docRef.current = doc;
    phaseRef.current = phase;
  }, [doc, phase]);

  const selected = doc.sections.find((s) => s.id === selectedId) ?? null;
  const status = lpStatus({ draft: doc, published });
  const dirty = doc !== savedDoc;

  const flash = useCallback((msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice((m) => (m === msg ? null : m)), 2800);
  }, []);

  /** いまの内容を下書きに保存する(保存中なら、それが終わってから) */
  const saveNow = useCallback(async () => {
    while (inflight.current) await inflight.current;
    const target = docRef.current;
    if (target === savedRef.current || phaseRef.current === "conflict") return;
    const run = (async () => {
      setPhase("saving");
      const r = await saveDraft(page.id, target, version.current).catch(() => ({ error: "保存できませんでした。通信の状態を確かめてください" }));
      if ("ok" in r) {
        version.current = r.updatedAt;
        savedRef.current = target;
        setSavedDoc(target);
        setPhase("idle");
      } else if ("conflict" in r) {
        setPhase("conflict");
      } else {
        setErrorMsg(r.error);
        setPhase("error");
      }
    })();
    inflight.current = run;
    try {
      await run;
    } finally {
      inflight.current = null;
    }
  }, [page.id]);

  // 自動保存: 変更が止まってから AUTOSAVE_MS 後
  useEffect(() => {
    if (doc === savedRef.current || phaseRef.current === "conflict") return;
    const t = window.setTimeout(() => void saveNow(), AUTOSAVE_MS);
    return () => window.clearTimeout(t);
  }, [doc, saveNow]);

  // 保存していない変更があるうちに、タブを閉じる・再読み込みしようとしたら確かめる
  useEffect(() => {
    const h = (e: BeforeUnloadEvent) => {
      if (!leaving.current && docRef.current !== savedRef.current) e.preventDefault();
    };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, []);

  const scrollTo = useCallback((id: string) => {
    requestAnimationFrame(() => document.getElementById(`lp-sec-${id}`)?.scrollIntoView({ behavior: "smooth", block: "start" }));
  }, []);

  const apply = useCallback((fn: (d: LpDoc) => LpDoc, key: string | null = null) => {
    const now = Date.now();
    setHist((h) => commit(h, fn(h.present), key, now));
  }, []);

  const ops: EditorOps = {
    apply,
    select: (id, opts) => {
      setSelectedId(id);
      setAdding(null);
      setHistoryOpen(false);
      if (id && opts?.scroll) scrollTo(id);
    },
    openAdd: (index) => {
      setAdding(index);
      setSelectedId(null);
      setHistoryOpen(false);
    },
    closeAdd: () => setAdding(null),
    insert: (type: LpSectionType) => {
      const id = newSectionId();
      const at = adding ?? doc.sections.length;
      apply((d) => insertSection(d, at, type, id));
      setAdding(null);
      setSelectedId(id);
      setTab("design");
      scrollTo(id);
    },
    move: (id, delta) => {
      apply((d) => moveSection(d, id, delta));
      scrollTo(id);
    },
    duplicate: (id) => {
      const copy = newSectionId();
      apply((d) => duplicateSection(d, id, copy));
      setSelectedId(copy);
      scrollTo(copy);
    },
    remove: (id) => {
      apply((d) => removeSection(d, id));
      setSelectedId(null);
      flash("セクションを削除しました（「元に戻す」で戻せます）");
    },
    setHidden: (id, hidden) => {
      apply((d) => setHidden(d, id, hidden));
      if (hidden) flash("お客様のページには表示しません（編集画面では薄く表示されます）");
    },
    notify: flash,
    openSite: (target) => {
      void (async () => {
        await saveNow();
        leaving.current = true;
        router.push(target === "nav" ? "/admin/lp/site" : target === "header" ? "/admin/lp/site/header" : "/admin/lp/site/footer");
      })();
    },
  };

  // キーボード: ⌘/Ctrl + Z で元に戻す、⌘/Ctrl + Shift + Z(または Y)でやり直す、Esc で選択を外す。
  // 文字を入力している欄の中では、その欄の「元に戻す」を優先する
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement | null)?.closest?.("input, textarea, select, [contenteditable]");
      const mod = e.metaKey || e.ctrlKey;
      const k = e.key.toLowerCase();
      if (typing) return;
      if (mod && k === "z") {
        e.preventDefault();
        setHist(e.shiftKey ? redo : undo);
      } else if (mod && k === "y") {
        e.preventDefault();
        setHist(redo);
      } else if (e.key === "Escape") {
        setSelectedId(null);
        setAdding(null);
      }
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, []);

  const publish = () =>
    startPublish(async () => {
      while (inflight.current) await inflight.current;
      const target = docRef.current;
      const r = await publishDraft(page.id, target, version.current).catch(() => ({ error: "公開できませんでした。通信の状態を確かめてください" }));
      if ("ok" in r) {
        version.current = r.updatedAt;
        savedRef.current = target;
        setSavedDoc(target);
        setPublished(target);
        setPhase("idle");
        if (r.navShared) {
          setSharedNote(sharedNoticeText("publish", r.navShared));
        } else {
          flash(
            r.navAdded
              ? `公開しました。ナビに「${r.navAdded}」を追加しました（変更は「ナビ・フッター」で）`
              : r.navFull
                ? "公開しました。ナビがいっぱいのため、ナビには追加していません。「ナビ・フッター」で入れ替えられます"
                : "公開しました。お客様のページに反映されています",
          );
        }
      } else if ("conflict" in r) {
        setPhase("conflict");
      } else {
        setErrorMsg(r.error);
        setPhase("error");
      }
    });

  /** 公開の前の確認(サンプルが残っているときだけ。止めずに、確認して直すか、そのまま公開するかを選ぶ) */
  const requestPublish = () => (left.total > 0 ? setConfirmingPublish(true) : publish());
  const pickSample = (key: string) => {
    const [sectionId, path] = key.split("\0");
    setConfirmingPublish(false);
    ops.select(sectionId, { scroll: true });
    window.setTimeout(() => (document.getElementsByClassName(sampleClass(sectionId, path))[0] as HTMLElement | undefined)?.focus({ preventScroll: true }), 300);
  };

  const leave = async () => {
    await saveNow();
    leaving.current = true;
    router.push(`/admin/lp/${page.id}`);
  };

  const reload = () => {
    leaving.current = true;
    window.location.reload();
  };

  const saveLabel =
    phase === "conflict" ? null : phase === "error" ? null : phase === "saving" ? "保存中…" : dirty ? "編集中…" : "下書きに保存済み";

  return (
    <div className="flex h-dvh flex-col bg-background text-foreground">
      <header className="flex h-14 shrink-0 items-center gap-2 border-b border-border bg-background px-2 sm:px-3">
        <button type="button" className="btn-icon" aria-label="LP の画面に戻る" onClick={() => void leave()}>
          <ChevronLeft />
        </button>
        <div className="min-w-0 flex-1 lg:flex-none">
          <p className="truncate text-[14px] leading-tight font-medium">{page.title}</p>
          <p className="mt-0.5 flex items-center gap-1.5 text-[11px] leading-none text-subtle" aria-live="polite">
            {saveLabel}
            {phase === "error" && (
              <>
                <span className="text-danger">{errorMsg ?? "保存できませんでした"}</span>
                <button type="button" className="underline" onClick={() => void saveNow()}>
                  もう一度保存
                </button>
              </>
            )}
          </p>
        </div>
        <span className="hidden md:inline-flex">
          <Tag tone={status === "draft" ? "neutral" : status === "published" ? "green" : "amber"}>{LP_STATUS_LABELS[status]}</Tag>
        </span>

        <div className="mx-auto hidden items-center rounded-full bg-muted p-0.5 shadow-raised sm:flex" role="group" aria-label="表示の幅">
          {(
            [
              ["pc", "PC", MonitorIcon],
              ["sp", "スマホ", SmartphoneIcon],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              aria-pressed={device === id}
              onClick={() => setDevice(id)}
              className={`flex h-7 items-center gap-1.5 rounded-full px-3 text-[12px] transition-colors ${device === id ? "bg-card font-medium text-foreground shadow-raised" : "text-subtle hover:text-foreground"}`}
            >
              <Icon />
              {label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1">
          <button type="button" className="btn-icon-ghost" aria-label="元に戻す" title="元に戻す（⌘/Ctrl + Z）" disabled={!hist.past.length} onClick={() => setHist(undo)}>
            <UndoIcon />
          </button>
          <button type="button" className="btn-icon-ghost" aria-label="やり直す" title="やり直す（⌘/Ctrl + Shift + Z）" disabled={!hist.future.length} onClick={() => setHist(redo)}>
            <RedoIcon />
          </button>
          <button
            type="button"
            className={`btn-ghost ${historyOpen ? "bg-hover-strong text-foreground" : ""}`}
            aria-pressed={historyOpen}
            onClick={() => {
              setHistoryOpen((v) => !v);
              setSelectedId(null);
              setAdding(null);
            }}
          >
            <ClockIcon />
            <span className="hidden md:inline">履歴</span>
          </button>
          <a href={`/admin/lp-preview/${page.id}`} target="_blank" rel="noopener" className="btn-secondary hidden sm:inline-flex" onClick={() => void saveNow()}>
            プレビュー
          </a>
          {canPublish && (
            <button type="button" className="btn-primary" disabled={publishing || phase === "conflict" || status === "published"} onClick={requestPublish}>
              {publishing ? "公開中…" : status === "draft" ? "公開する" : status === "changed" ? "変更を公開" : "公開中"}
            </button>
          )}
        </div>
      </header>

      {phase === "conflict" && (
        <div className="flex flex-wrap items-center gap-2 border-b border-border px-3 py-2 banner-warning rounded-none">
          <span className="flex-1">ほかの画面（または別の人）がこの LP を先に保存しました。最新の内容を読み込んでから編集してください。この画面のまだ保存していない変更は失われます。</span>
          <button type="button" className="btn-secondary" onClick={reload}>
            最新の内容を読み込む
          </button>
        </div>
      )}

      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <Canvas
          doc={doc}
          data={data}
          device={device}
          selectedId={selectedId}
          ops={ops}
          onFocusPart={setFocusedPart}
          sample={left}
          site={site}
          bannerOn={bannerOn}
          banner={welcome ? <SampleBanner pageId={page.id} total={left.total} onNext={goNext} onShownChange={setBannerOn} /> : null}
        />
        {/*
          スクロールバーの幅を常に確保する(scrollbar-gutter: stable)。確保しないと、デザイン案の縮小表示(幅から高さを決める)が
          「スクロールバーが出る → 幅が狭まり低くなる → 収まって消える → 広がる」を繰り返し、パネルが震える
        */}
        <aside
          className="h-[46dvh] shrink-0 overflow-y-auto overscroll-contain border-t border-border bg-card [scrollbar-gutter:stable] lg:h-auto lg:w-[380px] lg:border-t-0 lg:border-l"
          aria-label="編集パネル"
        >
          <Sidebar
            doc={doc}
            data={data}
            site={site}
            device={device}
            pageId={page.id}
            ops={ops}
            selected={selected}
            headerOpen={selectedId === HEADER_ID}
            fixedOpen={selectedId === FIXED_CTA_ID}
            adding={adding}
            allowedTypes={allowedTypes}
            tab={tab}
            onTab={setTab}
            publicUrl={publicUrl}
            isPublished={published != null}
            ai={ai}
            focusedPart={focusedPart}
            onAiApply={(next: LpSection) => {
              // 反映する前の内容を、履歴に「AI で変える前」として残す(元に戻すが効かなくなった後でも戻せるように)
              void createCheckpoint(page.id, docRef.current, "ai", "AI の案を反映する前");
              apply((d) => ({ ...d, sections: d.sections.map((s) => (s.id === next.id ? next : s)) }));
              flash("AI の案を反映しました（「元に戻す」で戻せます）");
            }}
            history={
              historyOpen
                ? {
                    onRestore: (restored, when) => {
                      apply(() => restored);
                      flash(`${when} の版に戻しました（下書き。公開するまでお客様側は変わりません）`);
                    },
                    onClose: () => setHistoryOpen(false),
                  }
                : null
            }
          />
        </aside>
      </div>

      {confirmingPublish && (
        <SamplePublishDialog
          total={left.total}
          rows={left.items.map((i) => {
            const sec = doc.sections.find((x) => x.id === i.sectionId);
            return { key: `${i.sectionId}\0${i.path}`, sectionLabel: sec ? LP_SECTIONS[sec.type].label : "", excerpt: i.excerpt };
          })}
          onFix={() => setConfirmingPublish(false)}
          onPublish={() => {
            setConfirmingPublish(false);
            publish();
          }}
          onPick={pickSample}
        />
      )}

      {sharedNote && (
        <div role="status" data-nav-shared className="fixed bottom-5 left-1/2 z-50 flex w-[min(92vw,640px)] -translate-x-1/2 flex-wrap items-center gap-x-3 gap-y-2 rounded-xl bg-foreground px-4 py-3 text-[13px] leading-relaxed text-background shadow-overlay">
          <span className="w-full sm:w-auto sm:min-w-0 sm:flex-1">{sharedNote}変更は「ナビ・フッター」で。</span>
          <button type="button" className="h-9 shrink-0 rounded-full bg-background px-3 text-[13px] font-medium text-foreground touch:h-11" onClick={() => (setSharedNote(null), ops.openSite("nav"))}>
            ナビ・フッターを開く
          </button>
          <button type="button" className="h-9 shrink-0 rounded-full px-2 text-[13px] underline touch:h-11" onClick={() => setSharedNote(null)}>
            閉じる
          </button>
        </div>
      )}
      {notice && (
        <div role="status" className="pointer-events-none fixed bottom-5 left-1/2 z-50 -translate-x-1/2 rounded-full bg-foreground px-4 py-2 text-[13px] text-background shadow-overlay">
          {notice}
        </div>
      )}
    </div>
  );
}
