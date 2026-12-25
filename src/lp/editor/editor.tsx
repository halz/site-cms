"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { ChevronLeft, ClockIcon, MonitorIcon, RedoIcon, SmartphoneIcon, Tag, UndoIcon } from "@/lp/host/ui";
import { type LpData, type LpDoc, LP_SECTIONS, type LpSection, type LpSectionType, LP_STATUS_LABELS, lpStatus, newSectionId } from "@/lp/core/doc";
import { ACCENT_BAND_NOTICE_MIN, accentBandIds, newAccentBand } from "@/lp/core/rhythm";
import { fixRows, needsFix } from "@/lp/core/needs";
import { sampleLeft } from "@/lp/core/sample";
import { type DocOp, opsFor } from "@/lp/core/track";
import { commit, duplicateSection, type History, initHistory, insertSection, moveSection, moveSectionTo, redo, removeSection, setHidden, setSectionProp, undo } from "@/lp/core/edit";
import { createCheckpoint, publishDraft, saveDraft } from "./actions";
import { type AiDraftEnv, AiDraftContext } from "./ai-draft";
import type { AiInfo } from "./ai-panel";
import { Canvas, sampleClass } from "./canvas";
import { createReveal } from "./reveal";
import { FixSummaryButton, needsPublishCheck, PublishCheckDialog, SampleBanner, useGoToNextSample } from "./sample-ui";
import { type EditorOps, FIXED_CTA_ID, HEADER_ID, type NotifyAction, type NotifyOptions, SEO_ID, Sidebar, type Tab } from "./sidebar";
import { type SeoContext, type SeoFix, type SeoItem, seoCheck, seoSummary } from "@/lp/core/seo-check";
import { focusSeoItem, useFocusWhenFixed } from "./seo-view";
import { fieldDomId } from "@/lp/core/seo-alt";
import { parseEditorFix, seoItemForFix } from "@/lp/core/seo-from";
import { SeoGbpDialog } from "./seo-gbp-dialog";
import { seoSettingsHref } from "./seo-links";
import { flashField } from "./seo-panel";
import { LinkPagesContext } from "./fields";
import type { LinkPage } from "./rich-toolbar";
import type { Device } from "./thumb";
import { type LpSiteView, sharedNoticeText } from "@/lp/core/site";
import { deleteConfirmText } from "@/lp/core/page-delete";
import { PageMenu } from "./page-menu";

export type EditorPage = { id: number; title: string; updatedAt: string; draft: LpDoc; published: LpDoc | null };

/** 最後の変更からこの時間(ms)たったら下書きに保存する */
const AUTOSAVE_MS = 800;
/** 削除に失敗したときの知らせ(固定の日本語。一覧・設定画面の DeleteLpButton と同じ文) */
const DELETE_FAILED = "削除できませんでした。通信の状態を確かめて、もう一度お試しください。";

type Phase = "idle" | "saving" | "error" | "conflict";

/** 画面の下の通知。undoOf = 「元に戻す」を出すときの、その操作の直後の内容(いまの内容と違えば、別の操作が入ったので出さない) */
type Notice = { id: number; text: string; ms: number; actions?: NotifyAction[]; undoOf?: LpDoc };

export function LpEditor({
  page,
  data,
  canPublish,
  publicUrl,
  ai,
  allowedTypes,
  welcome = false,
  site,
  linkPages,
  seo,
  initialFix = null,
  initialList = false,
  navLabel = null,
  deletePage,
}: {
  page: EditorPage;
  data: LpData;
  canPublish: boolean;
  publicUrl: string;
  ai: AiInfo | null;
  /** このアプリで使えるセクションの種類(追加の画面に出すもの) */
  allowedTypes: LpSectionType[];
  /** 見本から作った直後(?welcome=template): 見本の文の案内の帯を出す */
  welcome?: boolean;
  /** サイト共通のナビ・フッター(ページ間のナビのときだけ、ヘッダーとフッターが変わる) */
  site: LpSiteView;
  /** リンク先に選べるページ(太字・リンクの道具) */
  linkPages?: readonly LinkPage[];
  /** 「検索での見つかりやすさ」のチェックに要る、下書き以外の入力(サーバーが用意する) */
  seo: SeoContext;
  /** 詳細の画面の「直す」から来たときの飛び先(?fix=。形が違うものは無視する) */
  initialFix?: string | null;
  /** 詳細の画面の「先に直す」から来たとき(?list=1): 「未入力・見本の文」の一覧を出した状態で開く */
  initialList?: boolean;
  /** ナビでの名前(ナビに出ていなければ null)。削除の前の確認で、ナビから外れることを伝える */
  navLabel?: string | null;
  /** このページを削除する(Server Action。成功すると LP の一覧へ移る)。公開の権限がない人には渡さない(メニューを出さない) */
  deletePage?: (id: number) => Promise<void>;
}) {
  const router = useRouter();
  const [hist, setHist] = useState(() => initHistory(page.draft));
  // 履歴の最新(状態の更新を待たずに読める控え)。通知の「元に戻す」が、その操作の直後の内容かを確かめるために使う。履歴の更新は必ず update を通す
  const histRef = useRef(hist);
  // 写真の保存待ちの入れ先を追うための、文書を変えた操作の記録(core/track.ts)。並びを変えない変更(文字・写真・設定)は残さない。
  // 文書を変える入口はすべてこの update を通る: apply は操作の申告(hints)を確かめて記録し、申告の無い・確かめられない変更と、元に戻す・やり直す(hints なし)は「入れない」側に記録する
  const opLog = useRef<DocOp[]>([]);
  const [opSeq, setOpSeq] = useState(0);
  const update = useCallback((fn: (h: History) => History, hints?: readonly DocOp[] | ((before: LpDoc, after: LpDoc) => readonly DocOp[])) => {
    const prev = histRef.current;
    const next = fn(prev);
    if (next === prev) return;
    histRef.current = next;
    const ops = opsFor(prev.present, next.present, typeof hints === "function" ? hints(prev.present, next.present) : hints);
    if (ops.length) opLog.current = [...opLog.current, ...ops];
    setHist(next);
    setOpSeq(opLog.current.length);
  }, []);
  const doc = hist.present;
  const [savedDoc, setSavedDoc] = useState(page.draft); // サーバーに保存済みの内容
  const [published, setPublished] = useState(page.published);
  const [inNav, setInNav] = useState(navLabel !== null);
  const [phase, setPhase] = useState<Phase>("idle");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [adding, setAdding] = useState<number | null>(null); // セクションを追加する位置(追加パネルを開いている間)
  const [tab, setTab] = useState<Tab>("design");
  const [device, setDevice] = useState<Device>("pc");
  const [notice, setNotice] = useState<Notice | null>(null);
  const [reordering, setReordering] = useState(false); // セクションの並べ替えモード
  const [focusedPart, setFocusedPart] = useState<{ sectionId: string; path: string } | null>(null); // ページ上で最後にクリックした文章
  const [historyOpen, setHistoryOpen] = useState(false);
  const [publishing, startPublish] = useTransition();
  const [confirmingPublish, setConfirmingPublish] = useState(false);
  const [bannerOn, setBannerOn] = useState(false);
  // 強調色の帯が 3 つ以上になったことの知らせ(出す先のセクションの ID)。同じページでは 1 回だけ(閉じたあとも出し直さない)
  const [bandNoticeId, setBandNoticeId] = useState<string | null>(null);
  const bandNoticeDone = useRef(false);
  // 知らせは「いま 3 つ以上の帯があり、その先がまだ帯のまま」の間だけ出す。帯が 2 つ以下に減った(元に戻す・色やデザインを替える・削除・非表示)か、
  // 先のセクションが帯でなくなった・なくなったら、その場で消す。1 回だけ出す記録(bandNoticeDone)は残すので、やり直す・選び直しても出し直さない
  if (bandNoticeId) {
    const bands = accentBandIds(doc.sections, data);
    if (bands.length < ACCENT_BAND_NOTICE_MIN || !bands.includes(bandNoticeId)) setBandNoticeId(null);
  }
  // 見本の文のまま残っている文章(いまの内容から数える。書き換えると減る)
  const left = useMemo(() => sampleLeft(doc), [doc]);
  // 「未入力」(入れてほしい欄が空)と「見本の文」の一覧。一覧・上の札・キャンバスの破線・公開の前の確認は、この 1 つの結果を使う
  const fix = useMemo(() => needsFix(doc), [doc]);
  const fixRowList = useMemo(() => fixRows(fix.all), [fix]);
  const goNext = useGoToNextSample();

  // 検索での見つかりやすさ: 編集が止まって 300ms 後に数え直す(打つたびには数えない)。パネル・「ページ全体」の行・公開後の知らせは、この 1 つの結果を使う
  const [settled, setSettled] = useState(doc);
  useEffect(() => {
    if (doc === settled) return;
    const t = window.setTimeout(() => setSettled(doc), 300);
    return () => window.clearTimeout(t);
  }, [doc, settled]);
  const seoItems = useMemo(() => seoCheck({ ...seo, doc: settled }), [seo, settled]);
  const afterGbpSaved = useFocusWhenFixed("[data-seo-panel]", "gbp", seoItems.find((x) => x.id === "gbp")?.ok);
  // 「直す」で移った先から、検索のチェックへ戻る札を出している間
  const [seoReturn, setSeoReturn] = useState(false);
  const seoReturnRef = useRef(false);
  useEffect(() => {
    seoReturnRef.current = seoReturn;
  }, [seoReturn]);
  const [gbpOpen, setGbpOpen] = useState(false);
  const seoItemsRef = useRef(seoItems); // 詳細の画面の「直す」(?fix=)で開いたとき、その行き先の項目を探すための控え
  const fixItemRef = useRef<SeoItem["id"] | null>(null); // 「直す」を押した項目(戻る札・Esc で戻ったとき、その項目のボタンへフォーカスを戻す)
  const flashHold = useRef(0);
  useEffect(() => () => window.clearTimeout(flashHold.current), []);

  // 保存の処理(タイマー・非同期)から最新の値を読むための控え
  const version = useRef(page.updatedAt); // サーバーの updatedAt(先に誰かが保存していたら保存しない)
  const docRef = useRef(doc);
  const savedRef = useRef(savedDoc);
  const phaseRef = useRef(phase);
  const inflight = useRef<Promise<void> | null>(null);
  const leaving = useRef(false);
  const deleting = useRef(false); // ページを削除している間(保存はしない。消えたページへの保存の失敗を出さない)
  useEffect(() => {
    docRef.current = doc;
    phaseRef.current = phase;
  }, [doc, phase]);

  const selected = doc.sections.find((s) => s.id === selectedId) ?? null;
  const selectedRef = useRef(selectedId);
  useEffect(() => {
    selectedRef.current = selectedId;
  }, [selectedId]);
  const status = lpStatus({ draft: doc, published });
  const dirty = doc !== savedDoc;

  // 通知(同時に 1 つ。置き換わったら前の通知は消える。操作つきは 6 秒、ほかは 2.8 秒。マウスを乗せている間・ボタンにフォーカスがある間は消えない)
  const noticeSeq = useRef(0);
  const noticeHeld = useRef(false);
  const notify = useCallback((text: string, opts?: NotifyOptions) => {
    // undo = 直前の操作を元に戻す。いまの内容(その操作の直後)を覚えておき、別の操作が入ったら出さない
    const actions = opts?.actions ?? (opts?.action ? [opts.action] : undefined);
    setNotice({ id: ++noticeSeq.current, text, actions, undoOf: opts?.undo ? histRef.current.present : undefined, ms: opts?.ms ?? (opts?.undo || actions ? 6000 : 2800) });
  }, []);
  useEffect(() => {
    if (!notice) return;
    let t = 0;
    const tick = () => {
      if (noticeHeld.current) t = window.setTimeout(tick, 2000);
      else setNotice((n) => (n?.id === notice.id ? null : n));
    };
    t = window.setTimeout(tick, notice.ms);
    return () => window.clearTimeout(t);
  }, [notice]);

  /** 押したボタンが消えてフォーカスが body に落ちたとき、近くの部品へ移す(選んでいるセクションの「移動」ボタン → キャンバス) */
  const restoreFocus = useCallback(() => {
    requestAnimationFrame(() => {
      const a = document.activeElement;
      if (a && a !== document.body) return;
      const canvas = document.querySelector<HTMLElement>("[data-lp-canvas]");
      const id = selectedRef.current;
      const handle = id ? canvas?.querySelector<HTMLElement>(`[data-section-id="${id}"] [data-lp-section-handle]`) : null;
      (handle ?? canvas)?.focus({ preventScroll: true });
    });
  }, []);

  /** いまの内容を下書きに保存する(保存中なら、それが終わってから) */
  const saveNow = useCallback(async () => {
    while (inflight.current) await inflight.current;
    if (deleting.current) return;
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

  /** 内容を変える(履歴に 1 手として残る)。変わったか(何もしない操作でなかったか)を返す */
  const apply = useCallback(
    (fn: (d: LpDoc) => LpDoc, key: string | null = null, hints: readonly DocOp[] | ((before: LpDoc, after: LpDoc) => readonly DocOp[]) = []) => {
      const before = histRef.current;
      update((h) => commit(h, fn(h.present), key, Date.now()), hints);
      const changed = histRef.current !== before;
      // 3 つ目の強調色の帯を付けた瞬間だけ、そのセクションの設定パネルに、閉じられる 1 行の知らせを出す(同じページでは 1 回だけ。保存・公開は止めない。色は変えない)
      if (changed && !bandNoticeDone.current && histRef.current.present.theme.style !== undefined) {
        const id = newAccentBand(before.present.sections, histRef.current.present.sections, data);
        if (id) {
          bandNoticeDone.current = true;
          setBandNoticeId(id);
        }
      }
      return changed;
    },
    [update, data],
  );

  // 「AI で下書き」(タイトル・説明・写真の説明): AI 連携が使えるとき(ai がある)だけ、欄にボタンを出す。残りの回数は、使うたびにサーバーの答えで更新する
  const [aiRemaining, setAiRemaining] = useState(ai?.remaining ?? null);
  const aiDraftEnv: AiDraftEnv | null = ai
    ? {
        pageId: page.id,
        remaining: aiRemaining,
        getDoc: () => histRef.current.present,
        // 人が打ったのと同じ扱い(下書きの自動保存に乗る。公開はしない)。続けて打った入力とは別の 1 手にする(「元に戻す」で入れる前の値に戻る)
        apply: (t, text) =>
          t.kind === "alt"
            ? apply((d) => setSectionProp(d, t.sectionId, t.altPath, text), null, [{ k: "leaf", sectionId: t.sectionId }])
            : apply((d) => ({ ...d, meta: { ...d.meta, [t.kind]: text } }), null),
        notify: (text, opts) => notify(text, opts),
        used: setAiRemaining,
      }
    : null;

  const ops: EditorOps = {
    apply,
    bandNotice: bandNoticeId,
    closeBandNotice: () => setBandNoticeId(null),
    seq: opSeq,
    opsSince: (seq) => opLog.current.slice(seq),
    select: (id, opts) => {
      setSeoReturn(false);
      setSelectedId(id);
      setAdding(null);
      setHistoryOpen(false);
      if (id && opts?.scroll) scrollTo(id);
    },
    openAdd: (index) => {
      setSeoReturn(false);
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
    moveTo: (id, index) => apply((d) => moveSectionTo(d, id, index)),
    remove: (id) => {
      const s = doc.sections.find((x) => x.id === id);
      apply((d) => removeSection(d, id));
      setSelectedId(null);
      notify(`「${s ? LP_SECTIONS[s.type].label : "セクション"}」を削除しました`, { undo: true });
      restoreFocus();
    },
    setHidden: (id, hidden) => {
      apply((d) => setHidden(d, id, hidden));
      if (hidden) notify("お客様のページには表示しません（編集画面では薄く表示されます）");
    },
    notify,
    undoLast: () => update(undo),
    reorder: (on) => {
      setReordering(on);
      if (on) {
        setSelectedId(null);
        setAdding(null);
        setHistoryOpen(false);
      }
    },
    openSite: (target) => {
      void (async () => {
        await saveNow();
        leaving.current = true;
        router.push(target === "nav" ? "/admin/lp/site" : target === "header" ? "/admin/lp/site/header" : "/admin/lp/site/footer");
      })();
    },
  };

  /** 設定の画面などへ移る(下書きを保存してから) */
  const leaveTo = async (href: string) => {
    await saveNow();
    leaving.current = true;
    router.push(href);
  };

  /**
   * 検索のチェックの「直す」。セクションを選んで欄にフォーカス / 追加の画面を開く / 設定の画面へ(?from=lp-<id> で戻れる) / Google ビジネスプロフィールの確認。
   * 欄は、描かれるのを待って(最大 30 フレーム)フォーカスして 3 秒囲む。欄が見つからなければ、その内容の最初の欄に
   */
  const runFix = (fix: SeoFix, itemId?: SeoItem["id"]) => {
    fixItemRef.current = itemId ?? null;
    if (fix.kind === "section") {
      ops.select(fix.sectionId, { scroll: true });
      setTab("content");
      setSeoReturn(true);
      let n = 0;
      const tick = () => {
        const exact = fix.path ? document.getElementById(fieldDomId(fix.sectionId, fix.path)) : null;
        const first = n >= 30 || !fix.path ? document.querySelector<HTMLElement>("[data-lp-panel] [role=tablist] ~ div :is(textarea, select, input:not([type=checkbox], [type=hidden], [type=file], [type=radio]))") : null;
        const el = exact ?? first;
        if (el) {
          el.focus({ preventScroll: false });
          flashField(el, flashHold);
        } else if (n++ < 30) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    } else if (fix.kind === "add") {
      ops.openAdd(fix.type === "hero" ? 0 : doc.sections.length);
      setSeoReturn(true);
    } else if (fix.kind === "settings") {
      void leaveTo(seoSettingsHref(fix.to, fix.anchor, { kind: "lp", id: page.id }));
    } else if (fix.kind === "gbp") {
      setGbpOpen(true);
    }
  };
  const backToSeo = () => {
    const id = fixItemRef.current;
    fixItemRef.current = null;
    ops.select(SEO_ID);
    if (!id) return;
    // パネルが描かれるのを待って、その項目の「直す」ボタン(直って消えていれば、その行・「問題のない項目」)へ
    let n = 0;
    const tick = () => {
      const panel = document.querySelector("[data-seo-panel]");
      if (panel) focusSeoItem(panel, id);
      else if (n++ < 30) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  };
  // キーボード・読み込み時の処理から、最新の動きを呼ぶための控え
  const runFixRef = useRef(runFix);
  const backToSeoRef = useRef(backToSeo);
  useEffect(() => {
    runFixRef.current = runFix;
    backToSeoRef.current = backToSeo;
    seoItemsRef.current = seoItems;
  });

  // 詳細の画面の「直す」から来たとき(?fix=): 1 回だけ、その場所を開く。URL からは消す
  const fixDone = useRef(false);
  useEffect(() => {
    if (fixDone.current || !initialFix) return;
    fixDone.current = true;
    window.history.replaceState(window.history.state, "", `/admin/lp-editor/${page.id}`);
    const f = parseEditorFix(initialFix, docRef.current.sections.map((x) => x.id), allowedTypes);
    // 検証を通った値から項目を決める(戻る札・Esc で戻ったとき、パネルのその項目の「直す」へフォーカスを返す)
    const item = f ? (seoItemForFix(seoItemsRef.current, f) ?? undefined) : undefined;
    if (f?.kind === "section") runFixRef.current({ kind: "section", sectionId: f.sectionId, path: f.path }, item);
    else if (f?.kind === "add") runFixRef.current({ kind: "add", type: f.type as LpSectionType }, item);
  }, [initialFix, page.id, allowedTypes]);

  // キーボード: ⌘/Ctrl + Z で元に戻す、⌘/Ctrl + Shift + Z(または Y)でやり直す、Esc で選択を外す。
  // 文字を入力している欄の中では、その欄の「元に戻す」を優先する
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement | null)?.closest?.("input, textarea, select, [contenteditable]");
      const mod = e.metaKey || e.ctrlKey;
      const k = e.key.toLowerCase();
      // 「直す」で移った先では、Esc で検索のチェックへ戻る(欄に入力中でも。ダイアログが開いている間は、ダイアログが先に閉じる)
      if (e.key === "Escape" && seoReturnRef.current && !e.isComposing && !document.querySelector("dialog[open]")) {
        e.preventDefault();
        backToSeoRef.current();
        return;
      }
      // ダイアログが開いている間の Esc は、ダイアログを閉じるだけ(後ろの選択は変えない。変えると、開いたボタンが消えてフォーカスの戻り先がなくなる)
      if (e.key === "Escape" && document.querySelector("dialog[open]")) return;
      if (typing) return;
      if (mod && k === "z") {
        e.preventDefault();
        update(e.shiftKey ? redo : undo);
      } else if (mod && k === "y") {
        e.preventDefault();
        update(redo);
      } else if (e.key === "Escape") {
        setSelectedId(null);
        setAdding(null);
      } else if (e.altKey && !mod && (e.key === "ArrowUp" || e.key === "ArrowDown") && !e.isComposing) {
        // 文字入力の外で、セクションを選んでいるとき: Alt(⌥)+ ↑ / ↓ で上下へ移す(Delete は効かせない。文字を消すつもりで、セクションごと消す事故を避ける)
        const id = selectedRef.current;
        if (!id || !docRef.current.sections.some((x) => x.id === id)) return;
        e.preventDefault();
        const delta = e.key === "ArrowUp" ? -1 : 1;
        if (apply((d) => moveSection(d, id, delta))) scrollTo(id);
      }
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [update, apply, scrollTo]);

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
        // 初めての公開でナビに足されたかを、削除の確認の文に使う(画面を開いたときの値のままにしない)
        if (r.inNav !== undefined) setInNav(r.inNav);
        setPhase("idle");
        // 検索の確認(公開は止めない。要改善が 0 件なら足さない)。パネルと同じ計算。2 行目に分け、どの分岐でも「見る」を出す
        const seoOpen = seoSummary(seoCheck({ ...seo, doc: target })).open;
        const seoLine = seoOpen > 0 ? `\n検索の確認: 要改善 ${seoOpen} 件` : "";
        const seeSeo: NotifyAction[] = seoOpen > 0 ? [{ label: "見る", run: () => ops.select(SEO_ID) }] : [];
        // 検索の確認の行があるときは、読む時間のため 8 秒以上出す(マウス・フォーカスがある間は消えない)
        const seoMs = seoOpen > 0 ? 8000 : undefined;
        if (r.navShared) {
          // 共通のヘッダー・ナビ・フッターに切り替わったお知らせ。長めに出し、「ナビ・フッター」へ行けるボタンと(要改善があれば)「見る」を付ける
          notify(`${sharedNoticeText("publish", r.navShared)}変更は「ナビ・フッター」で。${seoLine}`, { actions: [{ label: "ナビ・フッターを開く", run: () => ops.openSite("nav") }, ...seeSeo], ms: 15000 });
        } else {
          notify(
            (r.navAdded
              ? `公開しました。ナビに「${r.navAdded}」を追加しました（変更は「ナビ・フッター」で）`
              : r.navFull
                ? "公開しました。ナビがいっぱいのため、ナビには追加していません。「ナビ・フッター」で入れ替えられます"
                : "公開しました。お客様のページに反映されています") + seoLine,
            seeSeo.length ? { actions: seeSeo, ms: seoMs } : undefined,
          );
        }
      } else if ("conflict" in r) {
        setPhase("conflict");
      } else {
        setErrorMsg(r.error);
        setPhase("error");
      }
    });

  /** 公開の前の確認(未入力か見本の文が残っているときだけ。止めずに、先に直すか、そのまま公開するかを選ぶ。検索だけでは出さない) */
  const requestPublish = () => (needsPublishCheck({ empty: fix.empty.length, sample: fix.sample.length }) ? setConfirmingPublish(true) : publish());
  /**
   * 一覧・確認の行から、その欄へ: セクションを選んで、ページ上で直接書ける欄ならその文章へ。
   * ページ上に出ていない欄(デザイン案で出ない項目・ギャラリーの写真の説明など)は、右のパネルの「内容」を開いて、その欄へ。
   * 欄が描かれるのを待って(最大 30 フレーム。固定の待ちはしない)、スクロールしてフォーカスする。
   */
  const pickFix = (key: string) => {
    const [sectionId, path] = key.split("\0");
    setConfirmingPublish(false);
    const direct = document.getElementsByClassName(sampleClass(sectionId, path)).length > 0;
    // ページ上の欄へ行くときは、セクションの頭へのなめらかなスクロールを始めない(欄を見せる動きと競り合って、最後に欄が外れるため)
    ops.select(sectionId, { scroll: !direct });
    if (!direct) setTab("content");
    let n = 0;
    let reveal: (() => boolean) | null = null;
    let settled = 0;
    const tick = () => {
      const el = direct ? (document.getElementsByClassName(sampleClass(sectionId, path))[0] as HTMLElement | undefined) : document.getElementById(fieldDomId(sectionId, path));
      if (el) {
        if (document.activeElement !== el) el.focus({ preventScroll: direct });
        if (!direct) el.scrollIntoView({ block: "center" });
        if (document.activeElement === el) {
          if (!direct) return;
          // 欄を見せる: 見える所へ出し、2 フレーム続けて動かす必要が無く、欄の中央が見えていたら終わり(選択の枠や帯の出入りで位置が動くことがあるため)
          reveal ??= createReveal(el);
          settled = reveal() ? settled + 1 : 0;
          if (settled >= 2) return;
        }
      }
      if (n++ < 60) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  };
  /** 一覧を出す(セクションの選択を外し、右のパネルの先頭の一覧へ。スマホでは、下のパネルを開く) */
  const focusFixList = () =>
    window.setTimeout(() => {
      const title = document.querySelector<HTMLElement>("[data-fix-list-title]");
      title?.scrollIntoView({ block: "start" });
      title?.focus({ preventScroll: true });
    }, 50);
  const showFixList = () => {
    setConfirmingPublish(false);
    ops.select(null);
    focusFixList();
  };
  useEffect(() => {
    // 開いた時点では何も選んでいないので、一覧へ移るだけ
    if (initialList) focusFixList();
    // 開いたときに 1 回だけ
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** プレビュー: 下書きを保存してから開く。MyCRM の画面の中(<html data-embed>)では、別のタブでは使えないので、同じ枠の中で開く(戻るボタンは、プレビューの帯の「管理画面へ戻る」) */
  const previewClick = (e: React.MouseEvent, href: string) => {
    if (document.documentElement.dataset.embed !== "1") return void saveNow();
    e.preventDefault();
    void saveNow().then(() => {
      leaving.current = true;
      router.push(href);
    });
  };

  const leave = async () => {
    await saveNow();
    leaving.current = true;
    router.push(`/admin/lp/${page.id}`);
  };

  /** このページを削除する(確認 → OK なら、保存していない変更は捨てて、LP の一覧へ移る。やめたら何も変わらない) */
  const [removing, startRemove] = useTransition();
  const [deleteFailedTick, setDeleteFailedTick] = useState(0); // 削除に失敗するたびに増やす(「ページのメニュー」のボタンへキーボードの位置を戻す合図)
  const removePage = () => {
    if (!deletePage || removing) return;
    // 確認でやめたら false を返す(メニューが、キーボードの位置を「ページのメニュー」のボタンへ戻す)
    if (!confirm(deleteConfirmText({ title: page.title, published: published != null, inNav: published != null && inNav }))) return false;
    startRemove(async () => {
      // 保存の途中なら、それが終わってから(消したページへの保存の失敗を出さない)。以後は保存も「ページを離れますか」の確認もしない
      deleting.current = true;
      while (inflight.current) await inflight.current;
      leaving.current = true;
      try {
        await deletePage(page.id);
      } catch (e) {
        // 移動(redirect)はそのまま通す。それ以外の失敗は、画面に残して知らせる
        if (String((e as { digest?: unknown } | null)?.digest ?? "").startsWith("NEXT_REDIRECT")) throw e;
        deleting.current = false;
        leaving.current = false;
        // 文は固定(e.message は付けない。本番では Next の英語の決まり文句になるため)
        notify(DELETE_FAILED);
        setDeleteFailedTick((n) => n + 1);
      }
    });
  };

  const reload = () => {
    leaving.current = true;
    window.location.reload();
  };

  const toggleHistory = () => {
    setHistoryOpen((v) => !v);
    setSelectedId(null);
    setAdding(null);
  };

  const saveLabel =
    phase === "conflict" ? null : phase === "error" ? null : phase === "saving" ? "保存中…" : dirty ? "編集中…" : "下書きに保存済み";

  return (
    <div className="ab-app flex h-dvh flex-col bg-background text-foreground">
      {/* 幅 320 でも横にはみ出さないよう、狭い画面では余白と札・ボタンの横の余白を詰める(ページ名が縮められる所は、もう 0 まで縮んでいる。「変更を公開」は「公開する」より幅が広いので、その分も見込む) */}
      <header className="relative z-50 flex h-14 shrink-0 items-center gap-0.5 border-b border-border bg-background px-1 sm:gap-2 sm:px-3 sm:max-md:px-2">
        <button type="button" className="btn-icon max-sm:size-11 sm:max-md:min-w-7!" aria-label="LP の画面に戻る" onClick={() => void leave()}>
          <ChevronLeft />
        </button>
        <div className="min-w-0 flex-1 lg:flex-initial">
          <p className="truncate text-[14px] leading-tight font-medium">{page.title}</p>
          <p className="mt-0.5 flex items-center gap-x-1.5 gap-y-0.5 text-[11px] leading-none whitespace-nowrap text-subtle max-md:flex-wrap" aria-live="polite">
            {saveLabel}
            {/* 削除を確定したあとは、遅れて届く保存の失敗は出さない(消えるページへの保存なので。削除に失敗したら、また出る) */}
            {phase === "error" && !removing && (
              <>
                {/* 幅 768 以上: 理由の文を出す(足りない幅は、ここを先に縮める。全部の文は title に残す)。幅 768 未満: 目には短い決まった文だけを出し、全部の理由の文は読み上げ用に残す(くわしい理由は「···」の中の「もう一度保存」の上にも出る)。幅が足りないときは「もう一度保存」を次の行へ回す(帯の高さ 56px の中に収まる) */}
                <span className="min-w-0 truncate text-danger max-md:sr-only" title={errorMsg ?? "保存できませんでした"} data-testid="save-error-text">
                  {errorMsg ?? "保存できませんでした"}
                </span>
                <span className="text-danger md:hidden" aria-hidden data-testid="save-error-short">
                  保存できません
                </span>
                {/* 幅 640 未満は、ここに入らない(「もう一度保存」は「···」の中の 44px の行) */}
                <button type="button" className="relative shrink-0 underline focus-visible:outline-2! focus-visible:outline-offset-1! before:absolute before:inset-x-0 before:-inset-y-[7px] before:content-[''] max-sm:hidden" onClick={() => void saveNow()}>
                  もう一度保存
                </button>
              </>
            )}
          </p>
        </div>
        <FixSummaryButton empty={fix.empty.length} sample={fix.sample.length} onClick={showFixList} />
        <span className="hidden xl:inline-flex">
          <Tag tone={status === "draft" ? "neutral" : status === "published" ? "green" : "amber"}>{LP_STATUS_LABELS[status]}</Tag>
        </span>

        {/* 幅 640 未満は出さない。幅 640〜767 は、絵を外して余白を詰め(約 50px)、ページ名と保存の失敗の知らせ(「もう一度保存」)に幅を譲る(文字の「PC」「スマホ」はそのまま) */}
        <div className="mx-auto hidden shrink-0 items-center rounded-full bg-muted p-0.5 shadow-raised sm:flex" role="group" aria-label="表示の幅">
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
              className={`flex h-7 items-center gap-1.5 rounded-full px-3 max-md:px-2.5 text-[12px] whitespace-nowrap transition-colors ${device === id ? "bg-card font-medium text-foreground shadow-raised" : "text-subtle hover:text-foreground"}`}
            >
              <Icon className="max-md:hidden" />
              {label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-0.5 sm:gap-1">
          <button type="button" className="btn-icon-ghost max-sm:size-11 sm:max-md:min-w-7!" aria-label="元に戻す" title="元に戻す（⌘/Ctrl + Z）" disabled={!hist.past.length} onClick={() => update(undo)}>
            <UndoIcon />
          </button>
          <button type="button" className="btn-icon-ghost max-sm:hidden sm:max-md:min-w-7!" aria-label="やり直す" title="やり直す（⌘/Ctrl + Shift + Z）" disabled={!hist.future.length} onClick={() => update(redo)}>
            <RedoIcon />
          </button>
          <button
            type="button"
            className={`btn-ghost max-sm:hidden ${historyOpen ? "bg-hover-strong text-foreground" : ""}`}
            aria-label="履歴"
            aria-pressed={historyOpen}
            onClick={toggleHistory}
          >
            <ClockIcon />
            <span className="hidden xl:inline">履歴</span>
          </button>
          <a href={`/admin/lp-preview/${page.id}`} target="_blank" rel="noopener" className="btn-secondary hidden sm:inline-flex" onClick={(e) => previewClick(e, `/admin/lp-preview/${page.id}`)}>
            プレビュー
          </a>
          {canPublish && (
            <button type="button" className="btn-primary max-sm:h-11 max-sm:px-2" disabled={publishing || phase === "conflict" || status === "published"} onClick={requestPublish}>
              {publishing ? "公開中…" : status === "draft" ? "公開する" : status === "changed" ? "変更を公開" : "公開中"}
            </button>
          )}
          {/* 幅 640 以上は、削除できる人にだけ(中身は削除だけ)。幅 640 未満は誰にでも(帯に入らない「やり直す・履歴・一覧」が入る。削除の行は、できる人だけ) */}
          <PageMenu
            onDelete={canPublish && deletePage ? removePage : undefined}
            deleting={removing}
            failedTick={deleteFailedTick}
            extras={{
              redo: { disabled: !hist.future.length, onClick: () => update(redo) },
              history: { onClick: toggleHistory },
              fix: { count: fix.empty.length + fix.sample.length, onClick: showFixList },
              retrySave: phase === "error" && !removing ? () => void saveNow() : null,
              retryReason: errorMsg ?? "保存できませんでした",
            }}
          />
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
          needs={fix.empty}
          site={site}
          linkPages={linkPages}
          bannerOn={bannerOn}
          pageId={page.id}
          reordering={reordering}
          banner={welcome ? <SampleBanner pageId={page.id} total={left.total} onNext={goNext} onShownChange={setBannerOn} /> : null}
        />
        {/*
          スクロールバーの幅を常に確保する(scrollbar-gutter: stable)。確保しないと、デザイン案の縮小表示(幅から高さを決める)が
          「スクロールバーが出る → 幅が狭まり低くなる → 収まって消える → 広がる」を繰り返し、パネルが震える
        */}
        <aside
          className={`h-[46dvh] shrink-0 overflow-y-auto overscroll-contain ${seoReturn ? "scroll-pt-28" : ""} border-t border-border bg-card [scrollbar-gutter:stable] lg:h-auto lg:w-[380px] lg:border-t-0 lg:border-l`}
          aria-label="編集パネル"
          data-lp-panel
        >
          <LinkPagesContext.Provider value={linkPages ?? null}>
            <AiDraftContext.Provider value={aiDraftEnv}>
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
              seoOpen={selectedId === SEO_ID}
              fix={{ rows: fixRowList, onPick: pickFix }}
              seo={{ items: seoItems, pageTitle: page.title, shopName: seo.data.shop.name, onFix: runFix, returnBar: seoReturn, onReturn: backToSeo }}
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
                notify("AI の案を反映しました（「元に戻す」で戻せます）");
              }}
              history={
                historyOpen
                  ? {
                      onRestore: (restored, when) => {
                        apply(() => restored);
                        notify(`${when} の版に戻しました（下書き。公開するまでお客様側は変わりません）`);
                      },
                      onClose: () => setHistoryOpen(false),
                    }
                  : null
              }
            />
            </AiDraftContext.Provider>
          </LinkPagesContext.Provider>
        </aside>
      </div>

      {gbpOpen && (
        <SeoGbpDialog
          shop={{ name: seo.data.shop.name, address: seo.data.shop.address, phone: seo.data.shop.phone }}
          canSave={canPublish}
          shopHref={seoSettingsHref("shop", "shopName", { kind: "lp", id: page.id })}
          onNavigate={leaveTo}
          onClose={() => setGbpOpen(false)}
          onSaved={() => {
            afterGbpSaved();
            setGbpOpen(false);
            router.refresh();
          }}
        />
      )}

      {confirmingPublish && (
        <PublishCheckDialog
          check={{ empty: fix.empty.length, sample: fix.sample.length, sampleHasFigure: fix.sampleHasFigure, seoHigh: seoSummary(seoItems).high }}
          rows={fixRowList}
          onFix={showFixList}
          onClose={() => setConfirmingPublish(false)}
          onPublish={() => {
            setConfirmingPublish(false);
            publish();
          }}
          onPick={pickFix}
        />
      )}

      {/* 通知。同時に 1 つ。「元に戻す」は、その操作が直前の 1 手のときだけ出す */}
      <div
        role="status"
        aria-live="polite"
        className={`fixed bottom-5 left-1/2 z-50 w-max max-w-[calc(100vw-2rem)] -translate-x-1/2 ${notice ? "" : "pointer-events-none"}`}
        onMouseEnter={() => (noticeHeld.current = true)}
        onMouseLeave={() => (noticeHeld.current = false)}
        onFocus={() => (noticeHeld.current = true)}
        onBlur={() => (noticeHeld.current = false)}
      >
        {notice && (
          <div className="flex flex-wrap items-center justify-end gap-x-2 gap-y-1 rounded-3xl bg-foreground py-2 pr-2 pl-4 text-[13px] text-background shadow-overlay" data-lp-notice data-notice-ms={notice.ms}>
            <span className="min-w-0 flex-1 basis-48 whitespace-pre-line [overflow-wrap:anywhere]">{notice.text}</span>
            {notice.actions?.map((a) => (
              <button
                key={a.label}
                type="button"
                className="min-h-11 shrink-0 rounded-full px-3 text-[13px] font-medium text-background underline decoration-background/50 underline-offset-2 hover:bg-background/15 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-background!"
                onClick={() => {
                  a.run();
                  setNotice(null);
                  restoreFocus();
                }}
              >
                {a.label}
              </button>
            ))}
            {!notice.actions && notice.undoOf && notice.undoOf === hist.present && (
              <button
                type="button"
                className="min-h-11 shrink-0 rounded-full px-3 text-[13px] font-medium text-background underline decoration-background/50 underline-offset-2 hover:bg-background/15 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-background!"
                onClick={() => {
                  update(undo);
                  setNotice(null);
                  restoreFocus();
                }}
              >
                元に戻す
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
