"use client";

// 画面の上での直接編集(写真の差し替え・項目の追加/削除/並べ替え・セクションのドラッグ)の、状態とイベント。
// 見た目は direct-overlay.tsx。LP の見た目(view.tsx)は、印(data-lp-photo・data-lp-item・data-lp-empty)を付けるだけで、道具は何も持たない。
//
// 作り方:
//  ・重ね描きの層は、LP の枠(Canvas のカード)の中に 1 枚だけ。セクションごとには作らない(100 セクションでも、描くものは「いま対象の部品」だけ)。
//  ・イベントは Canvas で 1 か所に受ける(このフックが返す handlers を、枠に付ける)。印は closest() で探す。
//  ・位置は、対象の要素の getBoundingClientRect() を、枠の左上からの距離にして決める。計り直すきっかけ:
//    内容(doc)の変更・選択や乗せている部品の変化・ResizeObserver(枠)・画像の読み込み(load)・フォントの読み込み・文字の入力。requestAnimationFrame で 1 描画 1 回にまとめる。
//  ・内容を変えるのは、すべて ops.apply(core/edit.ts の純関数)。並べ替え・追加・削除は 1 操作 = 1 手。ドラッグの途中の位置は履歴に入れない(離したとき 1 回)。
//  ・道具は、文字を入力している最中にフォーカス・選択範囲を奪わない(道具の mousedown は既定の動きを止める)。IME の変換中は、どのキーも扱わない。

import { type DragEvent, type KeyboardEvent, type MouseEvent, type PointerEvent, type ReactNode, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { LP_SECTIONS, type LpDoc, sectionListDef } from "@/lp/core/doc";
import { addListItem, addListItems, galleryItemOf, listInstances, moveListItem, photoAddNotice, placePhotos, removeListItem, setSectionPhoto } from "@/lp/core/edit";
import { type PhotoSlot, placeHints, resolveSlot } from "@/lp/core/track";
import { type AddChip, type Box, DirectOverlay, type DragVisual, type ItemRef, type ItemTool, type PhotoRef, type PhotoTool } from "./direct-overlay";
import { chipRect, finalIndex, innermostAt, insertionFor, nearestBoundary, overlaps, type Rect, rectOf, toolbarPlace, visibleFrame } from "./direct-geometry";
import { IMAGE_ACCEPT, uploadLpPhoto } from "./fields";
import { runPointerDrag } from "./pointer-drag";
import type { EditorOps } from "./sidebar";

const TOUCH_QUERY = "(pointer: coarse), (max-width: 767px)";
const IMAGE_NAME = /\.(jpe?g|png|webp|heic|heif)$/i;
const isImageFile = (f: File) => f.type.startsWith("image/") || IMAGE_NAME.test(f.name);
/** 画面に出せる形式(HEIC などは、ブラウザが描けないので控えを出さない) */
const canPreview = (f: File) => /^image\/(jpeg|png|webp)$/.test(f.type);

const photoKey = (p: PhotoRef) => `${p.sectionId}\0${p.path}`;
const samePhoto = (a: PhotoRef | null, b: PhotoRef | null) => a?.sectionId === b?.sectionId && a?.path === b?.path;
const sameItem = (a: ItemRef | null, b: ItemRef | null) => a?.sectionId === b?.sectionId && a?.list === b?.list && a?.index === b?.index;
const parseItem = (v: string | null): { list: string; index: number } | null => {
  const m = v ? /^(.*)\.(\d+)$/.exec(v) : null;
  return m ? { list: m[1], index: Number(m[2]) } : null;
};
const generic = (path: string) => path.replace(/\.\d+(?=\.|$)/g, ".*");
const sectionIdOf = (el: Element | null) => el?.closest("[data-section-id]")?.getAttribute("data-section-id") ?? null;
/** いちばん近い、縦にスクロールする親(見える範囲を決める枠)。無ければ null */
function scrollParent(el: HTMLElement): HTMLElement | null {
  for (let p = el.parentElement; p; p = p.parentElement) {
    const o = getComputedStyle(p).overflowY;
    if ((o === "auto" || o === "scroll") && p.scrollHeight > p.clientHeight) return p;
  }
  return null;
}
const sectionEl = (root: Element, id: string) => root.querySelector<HTMLElement>(`[data-section-id="${id}"]`);
const itemEl = (root: Element, r: { sectionId: string; list: string; index: number }) => sectionEl(root, r.sectionId)?.querySelector<HTMLElement>(`[data-lp-item="${r.list}.${r.index}"]`) ?? null;
const clientRect = (el: Element) => rectOf(el.getBoundingClientRect());

/** セクションの中で、点を含む部品(写真・項目)のうち、いちばん内側のもの */
function pickAt(sec: Element, selector: string, x: number, y: number): HTMLElement | null {
  const els = Array.from(sec.querySelectorAll<HTMLElement>(selector));
  const i = innermostAt(els.map(clientRect), x, y);
  return i < 0 ? null : els[i];
}

/** 文字の欄にフォーカスを入れて、カーソルを文字の最後に置く */
function focusEnd(el: HTMLElement) {
  el.focus();
  const sel = window.getSelection();
  if (!sel) return;
  const r = document.createRange();
  r.selectNodeContents(el);
  r.collapse(false);
  sel.removeAllRanges();
  sel.addRange(r);
}

/** 写真の保存待ち(1 つの写真の差し替え。ギャラリーに複数を落としたときは files が複数)。入れ先は番号でなく控え(slot)で持つ: 待っているあいだに起きた操作を当てはめて追いかける(core/track.ts) */
/** origin = 写真を選んだ(操作を始めた)ときにフォーカスがあった要素。落として入れたとき・分からないときは null */
type Upload = { slot: PhotoSlot; preview: string | null; error: string | null; files: File[]; origin: Element | null };
/** 操作のあとにフォーカスを入れる先(先頭から順に、入れられたものまで試す) */
type FocusTarget =
  | { k: "item"; sectionId: string; list: string; index: number; editable: boolean }
  | { k: "photo"; sectionId: string; path: string }
  | { k: "add"; sectionId: string; list: string }
  | { k: "handle"; sectionId: string };
type Layout = { photos: PhotoTool[]; item: ItemTool | null; chips: AddChip[]; landed: Box | null; touch: boolean };
const EMPTY: Layout = { photos: [], item: null, chips: [], landed: null, touch: false };

export type SectionGrab = { id: string; pointerId: number; x: number; y: number; touch: boolean };

export type DirectEdit = {
  /** 枠(LP のカード)に付ける */
  card: {
    onPointerMove: (e: PointerEvent<HTMLElement>) => void;
    onPointerLeave: () => void;
    onFocus: (e: React.FocusEvent<HTMLElement>) => void;
    onKeyDownCapture: (e: KeyboardEvent<HTMLElement>) => void;
    onClickCapture: (e: MouseEvent<HTMLElement>) => void;
  };
  /** キャンバス全体(スクロールする欄)に付ける: ファイルを落としても、ブラウザがそのファイルを開かないように */
  canvas: { onDragOver: (e: DragEvent<HTMLElement>) => void; onDragLeave: (e: DragEvent<HTMLElement>) => void; onDrop: (e: DragEvent<HTMLElement>) => void };
  /** 重ね描きの層(枠の中に 1 枚) */
  overlay: ReactNode;
  /** 操作の帯の持ち手の pointerdown */
  startSectionDrag: (e: PointerEvent<HTMLElement>, sectionId: string) => void;
};

export function useDirectEdit({
  doc,
  selectedId,
  ops,
  pageId,
  wrapper,
  onGrab,
}: {
  doc: LpDoc;
  selectedId: string | null;
  ops: EditorOps;
  pageId: number;
  /** 重ね描きの層を置く枠(LP のカード)。並べ替えモードの間は無い */
  wrapper: HTMLDivElement | null;
  /** セクションが 9 個以上のとき、持ち手のドラッグの開始で並べ替えモードへ移る(掴んだ状態を引き継ぐ) */
  onGrab: (g: SectionGrab) => void;
}): DirectEdit {
  const [hoverPhoto, setHoverPhoto] = useState<PhotoRef | null>(null);
  const [selPhoto, setSelPhoto] = useState<PhotoRef | null>(null);
  const [hoverItem, setHoverItem] = useState<ItemRef | null>(null);
  const [selItem, setSelItem] = useState<ItemRef | null>(null);
  const [uploads, setUploads] = useState<Record<string, Upload>>({});
  const [dropKey, setDropKey] = useState<string | null>(null);
  const [drag, setDrag] = useState<DragVisual | null>(null);
  const [landed, setLanded] = useState<ItemRef | null>(null);
  const [announce, setAnnounce] = useState("");
  const [bulk, setBulk] = useState<string | null>(null);
  const [layout, setLayout] = useState<Layout>(EMPTY);

  // 選んでいるセクションが変わったら、部品の選択・乗せている部品を外す(描画の途中で状態を直す決まりの書き方)
  const [prevSel, setPrevSel] = useState(selectedId);
  if (prevSel !== selectedId) {
    setPrevSel(selectedId);
    if (selItem && selItem.sectionId !== selectedId) setSelItem(null);
    if (selPhoto && selPhoto.sectionId !== selectedId) setSelPhoto(null);
    if (hoverItem && hoverItem.sectionId !== selectedId) setHoverItem(null);
  }

  // 最新の値(イベント・タイマー・非同期の処理から読む)
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  useLayoutEffect(() => {
    wrapperRef.current = wrapper;
  }, [wrapper]);
  const latest = useRef({ doc, selectedId, ops, pageId, uploads, onGrab });
  useLayoutEffect(() => {
    latest.current = { doc, selectedId, ops, pageId, uploads, onGrab };
  });
  const dragging = useRef(false);
  const stopDrag = useRef<(() => void) | null>(null);
  useEffect(() => () => stopDrag.current?.(), []);

  const notify = useCallback((msg: string, o?: Parameters<EditorOps["notify"]>[1]) => latest.current.ops.notify(msg, o), []);
  const say = useCallback((text: string) => setAnnounce((v) => (v === text ? `${text}​` : text)), []);
  const sectionOf = (id: string) => latest.current.doc.sections.find((s) => s.id === id);
  const listInfo = (sectionId: string, list: string) => {
    const s = sectionOf(sectionId);
    return s ? listInstances(s).find((l) => l.path === list) : undefined;
  };

  // ---- 位置の計り直し ----
  const measure = (): Layout => {
    const root = wrapperRef.current;
    if (!root) return EMPTY;
    const wr = root.getBoundingClientRect();
    const rel = (r: DOMRect): Box => ({ x: r.left - wr.left, y: r.top - wr.top, w: r.width, h: r.height });
    const touch = window.matchMedia(TOUCH_QUERY).matches;
    const size = touch ? 44 : 32;
    const cur = latest.current;
    const section = selectedId ? cur.doc.sections.find((s) => s.id === selectedId) : undefined;
    const sec = selectedId ? sectionEl(root, selectedId) : null;

    // 項目の道具(選んでいるセクションの中だけ)
    let item: ItemTool | null = null;
    let toolRect: Rect | null = null;
    let itemNode: HTMLElement | null = null;
    const act = hoverItem ?? selItem;
    if (section && sec && act && act.sectionId === selectedId) {
      const info = listInfo(act.sectionId, act.list);
      itemNode = itemEl(root, act);
      if (info && itemNode && act.index < info.count) {
        const ir = itemNode.getBoundingClientRect();
        const sr = sec.getBoundingClientRect();
        const parentPath = act.list.replace(/\.\d+\.[^.]+$/, "");
        const hasParent = parentPath !== act.list && /\.\d+\./.test(act.list);
        const parentDef = hasParent ? sectionListDef(section.type, generic(parentPath)) : undefined;
        // 狭い幅(幅 320 など)では、文字つきのボタンをアイコンだけにして、帯が画面の幅に収まるようにする
        const fullW = (hasParent ? size + 40 : 0) + size * 4 + 96 + 16;
        const compact = fullW > wr.width - 8;
        const toolW = compact ? (hasParent ? size : 0) + size * 5 + 17 : fullW; // 17 = 左右の余白 8 + 区切り線 9
        const toolH = size + 4;
        // 置き場(上・下)は、セクションの上端ではなく、スクロールする枠の中で実際に見えている範囲で決める
        const scroller = scrollParent(root);
        const at = toolbarPlace(rectOf(ir), { w: toolW, h: toolH }, visibleFrame(rectOf(sr), scroller ? rectOf(scroller.getBoundingClientRect()) : null));
        const showName = !compact && ir.width >= toolW + 110;
        // 帯は右端に揃えて、幅は中身で決まる(名前の表示のぶんは左へ伸びる)
        toolRect = { left: at.left - wr.left - (showName ? 130 : 0), top: at.top - wr.top, right: at.left - wr.left + toolW, bottom: at.top - wr.top + toolH };
        item = {
          ref: act,
          box: rel(ir),
          place: { right: wr.width - (at.left - wr.left + toolW), top: at.top - wr.top },
          label: info.def.label,
          parentLabel: parentDef?.label ?? null,
          count: info.count,
          max: info.def.max,
          selected: sameItem(selItem, act),
          size,
          showName,
          compact,
        };
      }
    }

    // 保存待ちの写真は、控えに、待っているあいだに起きた操作を当てはめて「いまの場所」を出す(項目が動いても、同じ項目の上に出す。入れ先が無くなったものは出さない)
    const upAt = new Map<string, Upload>();
    for (const u of Object.values(cur.uploads)) {
      const at = resolveSlot(u.slot, cur.ops.opsSince(u.slot.seq));
      if (at) upAt.set(photoKey(at), u);
    }

    // 写真の道具: 空の写真はいつも・乗せている写真・選んでいる写真・保存中の写真・ファイルを乗せている写真
    const photos: PhotoTool[] = [];
    const seen = new Set<string>();
    root.querySelectorAll<HTMLElement>("[data-lp-photo]").forEach((el) => {
      const path = el.getAttribute("data-lp-photo");
      const sectionId = sectionIdOf(el);
      if (!path || !sectionId) return;
      const ref = { sectionId, path };
      const key = photoKey(ref);
      const empty = el.hasAttribute("data-lp-photo-empty");
      const up = upAt.get(key) ?? null;
      const hovered = samePhoto(hoverPhoto, ref) && (!itemNode || itemNode.contains(el));
      const selected = samePhoto(selPhoto, ref) && sectionId === selectedId;
      if (seen.has(key) || !(empty || up || hovered || selected || dropKey === key)) return;
      const r = el.getBoundingClientRect();
      if (r.width < 4 || r.height < 4) return;
      seen.add(key);
      const secRect = el.closest("[data-section-id]")!.getBoundingClientRect();
      photos.push({
        ...ref,
        key,
        label: (el.getAttribute("aria-label") ?? "").replace(/^写真を(変える|選ぶ)[（(]?/, "").replace(/[）)]$/, ""),
        box: rel(r),
        empty,
        large: r.height >= secRect.height * 0.7 && r.width >= 300,
        state: selected ? "selected" : hovered ? "hover" : "idle",
        upload: up ? { preview: up.preview, error: up.error } : null,
        dropping: dropKey === key,
      });
    });

    // 一覧の末尾の「＋ 追加」(選んでいるセクションの、各一覧)
    const chips: AddChip[] = [];
    if (section && sec && !dragging.current) {
      const byList = new Map<string, HTMLElement[]>();
      sec.querySelectorAll<HTMLElement>("[data-lp-item]").forEach((el) => {
        const p = parseItem(el.getAttribute("data-lp-item"));
        if (p) (byList.get(p.list) ?? byList.set(p.list, []).get(p.list)!).push(el);
      });
      const h = size;
      for (const inst of listInstances(section)) {
        const els = byList.get(inst.path);
        let cx: number;
        let y: number;
        if (inst.count > 0 && els?.length) {
          const rs = els.map((e) => e.getBoundingClientRect());
          const l = Math.min(...rs.map((r) => r.left));
          const r = Math.max(...rs.map((x) => x.right));
          cx = (l + r) / 2 - wr.left;
          y = Math.max(...rs.map((x) => x.bottom)) - wr.top + 8;
        } else if (inst.count === 0) {
          const hint = sec.querySelector<HTMLElement>(`[data-lp-empty="${inst.path}"]`);
          const parent = hint ? null : sec.querySelector<HTMLElement>(`[data-lp-item="${inst.path.replace(/\.[^.]+$/, "")}"]`);
          const r = (hint ?? parent)?.getBoundingClientRect();
          if (!r) continue;
          cx = (r.left + r.right) / 2 - wr.left;
          y = hint ? r.bottom - wr.top - h - 8 : r.bottom - wr.top + 4;
        } else continue;
        chips.push({ key: `${selectedId}:${inst.path}`, sectionId: section.id, path: inst.path, label: inst.def.label, count: inst.count, max: inst.def.max, cx: Math.max(120, Math.min(wr.width - 120, cx)), y, photo: Boolean(inst.def.photo), busy: bulk === section.id });
      }
      // 近い位置の「＋ 追加」が重ならないように、少しずつ下へずらす
      chips.sort((a, b) => a.y - b.y);
      chips.forEach((c, i) => {
        for (let j = 0; j < i; j++) if (Math.abs(chips[j].cx - c.cx) < 280 && c.y - chips[j].y < h + 4) c.y = chips[j].y + h + 6;
      });
      // 項目の道具が出ているあいだ、道具と重なる(隣の一覧の)「＋ 追加」は隠す。道具は常に前で、全部のボタンが押せるように(押す先が「行を追加」に化けない)
      if (toolRect) {
        const tr = toolRect;
        for (let i = chips.length - 1; i >= 0; i--) {
          const c = chips[i];
          const text = c.busy ? "保存中…" : c.photo ? `${c.label}を追加（複数可）` : `${c.label}を追加`;
          if (overlaps(chipRect(c.cx, c.y, text.length + 8, h), tr, 4)) chips.splice(i, 1);
        }
      }
    }

    let landedBox: Box | null = null;
    if (landed) {
      const el = itemEl(root, landed);
      if (el) landedBox = rel(el.getBoundingClientRect());
    }
    return { photos, item, chips, landed: landedBox, touch };
  };
  const measureRef = useRef(measure);
  useLayoutEffect(() => {
    measureRef.current = measure;
  });
  const raf = useRef(0);
  const schedule = useCallback(() => {
    if (raf.current) return;
    raf.current = requestAnimationFrame(() => {
      raf.current = 0;
      setLayout(measureRef.current());
    });
  }, []);
  useEffect(() => {
    schedule();
  }, [doc, selectedId, hoverPhoto, selPhoto, hoverItem, selItem, uploads, dropKey, landed, bulk, drag, schedule]);
  useEffect(() => {
    const root = wrapper;
    if (!root) return;
    const ro = new ResizeObserver(schedule);
    ro.observe(root);
    root.addEventListener("load", schedule, true); // 画像の読み込み完了
    root.addEventListener("input", schedule, true); // 文字の入力で、高さが変わる
    window.addEventListener("resize", schedule);
    void document.fonts?.ready.then(schedule);
    return () => {
      ro.disconnect();
      root.removeEventListener("load", schedule, true);
      root.removeEventListener("input", schedule, true);
      window.removeEventListener("resize", schedule);
      cancelAnimationFrame(raf.current);
      raf.current = 0;
    };
  }, [wrapper, schedule]);

  // ---- フォーカスの行き先 ----
  // 操作のあとは、押していた部品が消えるので、近くの部品へフォーカスを移す(body に落とさない)。内容が変わって描き直されたあと(と、「＋ 追加」は位置を計り直したあと)に入れる
  const pending = useRef<FocusTarget[] | null>(null);
  const focusOn = (root: HTMLElement, t: FocusTarget): boolean => {
    const sec = sectionEl(root, t.sectionId);
    let el: HTMLElement | null = null;
    if (t.k === "item") {
      el = itemEl(root, t);
      const editable = t.editable ? (el?.querySelector<HTMLElement>("[contenteditable]") ?? null) : null;
      if (editable) {
        focusEnd(editable);
        el?.scrollIntoView({ block: "nearest" });
        return true;
      }
    } else if (t.k === "photo") el = sec?.querySelector<HTMLElement>(`[data-lp-photo="${t.path}"]`) ?? null;
    else if (t.k === "add") el = root.querySelector<HTMLElement>(`[data-lp-add="${t.list}"]:not(:disabled)`);
    else el = sec?.querySelector<HTMLElement>("[data-lp-section-handle]") ?? null;
    if (!el) return false;
    el.focus({ preventScroll: true });
    if (document.activeElement !== el) return false;
    el.scrollIntoView({ block: "nearest" });
    return true;
  };
  const runFocus = (final: boolean) => {
    const list = pending.current;
    const root = wrapperRef.current;
    if (!list || !root) return;
    for (const t of list) {
      if (focusOn(root, t)) break;
      if (t.k === "add" && !final) return; // 「＋ 追加」は、位置を計り直したあとに現れる
    }
    pending.current = null;
  };
  const runFocusRef = useRef(runFocus);
  useLayoutEffect(() => {
    runFocusRef.current = runFocus;
  });
  useLayoutEffect(() => {
    runFocusRef.current(false);
  }, [doc]);
  useLayoutEffect(() => {
    runFocusRef.current(true);
  }, [layout]);
  const setFocusAfter = (...targets: FocusTarget[]) => {
    pending.current = targets;
  };

  // ---- 項目の操作 ----
  /** 項目を足した直後の内容(足してから何も変えていない間だけ、⌘Z で足したことを取り消す。下の onKeyDownCapture) */
  const justAdded = useRef<{ doc: LpDoc; sectionId: string; list: string; index: number; field: Element | null } | null>(null);
  // 足した項目の欄(足した直後に自動でフォーカスが入る欄)から、フォーカスが離れたら、特例は終わり。一度離れて戻っても、復活させない(別の欄・サイドバー・ページの空白へ移った場合を含む)
  useEffect(() => {
    const fieldOf = (el: EventTarget | null) => (el instanceof Element ? (el.closest("[contenteditable]") ?? el) : null);
    const onIn = (e: FocusEvent) => {
      const j = justAdded.current;
      if (!j) return;
      const f = fieldOf(e.target);
      if (!j.field && f?.closest(`[data-lp-item="${j.list}.${j.index}"]`) && f.closest("[contenteditable]")) j.field = f; // 足した項目の欄への、最初のフォーカス
      else if (f !== j.field) justAdded.current = null;
    };
    const onOut = (e: FocusEvent) => {
      const j = justAdded.current;
      if (j && j.field && fieldOf(e.target) === j.field) justAdded.current = null;
    };
    document.addEventListener("focusin", onIn);
    document.addEventListener("focusout", onOut);
    return () => {
      document.removeEventListener("focusin", onIn);
      document.removeEventListener("focusout", onOut);
    };
  }, []);
  const addAt = (sectionId: string, list: string, index: number) => {
    const info = listInfo(sectionId, list);
    if (!info || info.count >= info.def.max || !info.def.create) return;
    const box: { doc: LpDoc | null } = { doc: null };
    if (
      latest.current.ops.apply(
        (d) => {
          box.doc = addListItem(d, sectionId, list, index);
          return box.doc;
        },
        null,
        [{ k: "list-add", sectionId, list, index, n: 1 }],
      )
    ) {
      justAdded.current = box.doc ? { doc: box.doc, sectionId, list, index, field: null } : null;
      setFocusAfter({ k: "item", sectionId, list, index, editable: true });
      say(`${info.def.label} ${index + 1} を追加しました`);
    }
  };
  /** 一覧から項目が無くなったあとの行き先: 隣の項目 → 空になったら一覧の「＋ 追加」→(入れ子なら親の項目)→ セクションの操作の帯 */
  const afterListShrinks = (sectionId: string, list: string, index: number, count: number): FocusTarget[] => {
    const parent = /^(.*)\.(\d+)\.[^.]+$/.exec(list);
    return [
      ...(count > 1 ? [{ k: "item", sectionId, list, index: Math.min(index, count - 2), editable: false } as const] : []),
      { k: "add", sectionId, list },
      ...(parent ? [{ k: "item", sectionId, list: parent[1], index: Number(parent[2]), editable: false } as const] : []),
      { k: "handle", sectionId },
    ];
  };
  const removeItemAt = (r: ItemRef) => {
    const info = listInfo(r.sectionId, r.list);
    if (!info) return;
    const name = `${info.def.label} ${r.index + 1}`;
    if (!latest.current.ops.apply((d) => removeListItem(d, r.sectionId, r.list, r.index), null, [{ k: "list-remove", sectionId: r.sectionId, list: r.list, index: r.index }])) return;
    notify(`${name} を削除しました`, { undo: true });
    say(`${name} を削除しました`);
    setSelItem(null);
    setHoverItem(null);
    setFocusAfter(...afterListShrinks(r.sectionId, r.list, r.index, info.count));
  };
  const moveItemTo = (r: ItemRef, to: number) => {
    const info = listInfo(r.sectionId, r.list);
    if (!info || to < 0 || to >= info.count || to === r.index) return false;
    if (!latest.current.ops.apply((d) => moveListItem(d, r.sectionId, r.list, r.index, to), null, [{ k: "list-move", sectionId: r.sectionId, list: r.list, from: r.index, to }])) return false;
    say(`${info.def.label} ${r.index + 1} を ${to + 1} 番目に移しました`);
    return true;
  };

  // ---- 写真の操作 ----
  const input = useRef<HTMLInputElement>(null);
  const picking = useRef<{ kind: "photo"; ref: PhotoRef } | { kind: "gallery"; sectionId: string; list: string } | null>(null);
  const pickOrigin = useRef<Element | null>(null);
  const uploadSeq = useRef(0);

  /** その写真の場所で、いま保存待ち(または失敗中)の写真 */
  const uploadAt = (ref: PhotoRef): { id: string; up: Upload } | null => {
    const cur = latest.current;
    for (const [id, up] of Object.entries(cur.uploads)) {
      const at = resolveSlot(up.slot, cur.ops.opsSince(up.slot.seq));
      if (at && at.sectionId === ref.sectionId && at.path === ref.path) return { id, up };
    }
    return null;
  };
  const dropUpload = (id: string) =>
    setUploads((u) => {
      const { [id]: gone, ...others } = u;
      if (gone?.preview) URL.revokeObjectURL(gone.preview);
      return others;
    });
  const failUpload = (id: string, error: string) => {
    setUploads((u) => {
      const cur = u[id];
      if (!cur) return u;
      if (cur.preview) URL.revokeObjectURL(cur.preview); // 失敗したら、選んだ写真の控えは外して、元の写真に戻す
      return { ...u, [id]: { ...cur, preview: null, error } };
    });
    notify(`写真を保存できませんでした（${error}）`, { action: { label: "もう一度", run: () => retryUpload(id) }, ms: 8000 });
  };

  /**
   * 操作を始めた要素(origin)に、いまもフォーカスがあるか。あるいは、その要素が描き直し・無効化で無くなって(押せなくなって)フォーカスが落ちただけか。
   * そのときだけ、終わったあとにフォーカスを写真へ戻してよい。待っているあいだに別の写真・道具・入力欄へ移っていたら、取らない。origin = null(落とした・分からない)は、触らない
   */
  const focusHeld = (origin: Element | null): boolean => {
    if (!origin) return false;
    const active = document.activeElement;
    if (active === origin) return true;
    const lost = !active || active === document.body;
    return lost && (!origin.isConnected || (origin instanceof HTMLButtonElement && origin.disabled));
  };

  /**
   * 保存して、できたら 1 回の差し替えで入れる(ギャラリーに複数を落としたときも、差し替えと追加で 1 手)。
   * 入れる場所は、控え(slot)に、待っているあいだに起きた操作を当てはめて決める(中身の照合はしない)。項目・セクションが消えた・元に戻す・確実に追えない変更が入ったときは、入れずに選び直しを案内する
   */
  const runUpload = async (id: string, up: Upload) => {
    const { files } = up;
    const urls: string[] = [];
    let failed: string | null = null;
    for (const [i, f] of files.entries()) {
      if (i > 0) notify(`写真を保存中…（${i + 1} / ${files.length}）`, { ms: 60000 });
      const r = await uploadLpPhoto(latest.current.pageId, f);
      if ("error" in r) {
        if (i === 0) return failUpload(id, r.error); // 最初の 1 枚が保存できなければ、何も入れない
        failed ??= r.error;
      } else urls.push(r.url);
    }
    // フォーカスを戻すのは、操作を始めた要素に残っているとき、またはその要素が描き直しで無くなってフォーカスが落ちたときだけ。
    // 待っているあいだに別の写真・道具・入力欄へ移っていたら、そのまま(取らない)
    const keepFocus = focusHeld(up.origin);
    const box: { v: ReturnType<typeof placePhotos> } = { v: null };
    const ops = latest.current.ops;
    const target = resolveSlot(up.slot, ops.opsSince(up.slot.seq));
    if (target)
      ops.apply(
        (d) => {
          box.v = placePhotos(d, target.sectionId, target.path, urls);
          return box.v ? box.v.doc : d;
        },
        null,
        // 写真の差し替え(leaf)と、ギャラリーの 2 枚目以降の追加(list-add。ほかの保存待ちの入れ先をずらす)
        () => placeHints(target.sectionId, box.v),
      );
    dropUpload(id);
    const placed = box.v;
    if (!placed) {
      const msg = "写真は保存しましたが、入れる場所が変わったため、入れていません。もう一度、写真を選んでください";
      notify(msg, { ms: 8000 });
      say(msg);
      return;
    }
    if (keepFocus && target) setFocusAfter({ k: "photo", sectionId: target.sectionId, path: placed.path }, { k: "handle", sectionId: target.sectionId });
    // 通知の枚数は、実際に入った数(差し替えた 1 枚 + 足せた枚数)。上限で足せなかった分は、その数と理由を同じ通知で知らせる
    if (failed || placed.skipped > 0 || files.length > 1) {
      const n = photoAddNotice({ done: urls.length - placed.skipped, leftOut: placed.skipped, failed, verb: "入れ" });
      notify(n.text, n.undo ? { undo: true } : undefined);
    }
  };

  const startUpload = (ref: PhotoRef, files: File[], origin: Element | null) => {
    const hit = uploadAt(ref);
    if (hit && hit.up.error === null) return; // 保存中は、別の写真を受けない
    if (!sectionOf(ref.sectionId) || !files.length) return;
    const slot: PhotoSlot = { target: { sectionId: ref.sectionId, path: ref.path }, seq: latest.current.ops.seq };
    const id = `u${++uploadSeq.current}`;
    const up: Upload = { slot, preview: canPreview(files[0]) ? URL.createObjectURL(files[0]) : null, error: null, files, origin };
    if (hit) dropUpload(hit.id); // 失敗していた写真は、選び直したものに置き換える
    setUploads((u) => ({ ...u, [id]: up }));
    void runUpload(id, up);
  };
  function retryUpload(id: string) {
    const old = latest.current.uploads[id];
    if (!old || old.error === null) return;
    const at = resolveSlot(old.slot, latest.current.ops.opsSince(old.slot.seq));
    if (!at) {
      // 入れ先が無くなった失敗は、やり直せない(別の場所に入れない)
      dropUpload(id);
      notify("入れる場所が変わったため、やり直せません。もう一度、写真を選んでください", { ms: 8000 });
      return;
    }
    const slot: PhotoSlot = { target: at, seq: latest.current.ops.seq };
    const up: Upload = { slot, preview: canPreview(old.files[0]) ? URL.createObjectURL(old.files[0]) : null, error: null, files: old.files, origin: document.activeElement };
    setUploads((u) => ({ ...u, [id]: up }));
    void runUpload(id, up);
  }

  /** ギャラリーに、複数の写真をまとめて足す(1 手) */
  const addGallery = async (sectionId: string, list: string, files: File[], origin: Element | null) => {
    const info = listInfo(sectionId, list);
    if (!info) return;
    const room = info.def.max - info.count;
    if (room <= 0) return notify(`${info.def.max} 枚までです`);
    const take = files.slice(0, room);
    // 追加先は「そのセクションの、その一覧」。保存待ちのあいだに、元に戻す・やり直す・AI の反映・一覧のまとめての置き換え・セクションの削除が入ったら、入れない
    // (一覧の中の項目の追加・削除・並べ替えは、末尾へ足すので関係しない。入れ先の書き換えは、写真の差し替えと同じ resolveSlot)
    const slot: PhotoSlot = { target: { sectionId, path: list }, seq: latest.current.ops.seq };
    setBulk(sectionId);
    const urls: string[] = [];
    let failed: string | null = null;
    for (const [i, f] of take.entries()) {
      notify(`写真を保存中…（${i + 1} / ${take.length}）`, { ms: 60000 });
      const r = await uploadLpPhoto(latest.current.pageId, f);
      if ("error" in r) failed ??= r.error;
      else urls.push(r.url);
    }
    setBulk(null);
    if (!resolveSlot(slot, latest.current.ops.opsSince(slot.seq))) {
      if (urls.length || failed) notify("入れる場所が変わったため、入れていません。もう一度、写真を選んでください", { ms: 8000 });
      return;
    }
    // 実際に入った枚数(待っているあいだに空きが減って、選んだ枚数より少ないことがある)
    const box = { len: 0, added: 0 };
    if (urls.length) {
      // 追加のあとのフォーカス: 操作を始めた要素にあったとき(押せない間に落ちたときも)だけ、足した最初の写真へ。なければ「写真を追加」→ 操作の帯。別の場所へ移っていたら、そのまま
      const keepFocus = focusHeld(origin);
      const countIn = (d: LpDoc) => {
        const s = d.sections.find((x) => x.id === sectionId);
        return s ? (listInstances(s).find((l) => l.path === list)?.count ?? 0) : 0;
      };
      latest.current.ops.apply(
        (d) => {
          box.len = countIn(d);
          const out = addListItems(d, sectionId, list, box.len, urls.map((src) => ({ src, caption: "", alt: "" })));
          box.added = countIn(out) - box.len;
          return out;
        },
        null,
        // 末尾への追加(上限で、足せた数は変わる)。ほかの保存待ちの入れ先は、末尾より前なので動かない
        (_before, after) => [{ k: "list-add", sectionId, list, index: box.len, n: countIn(after) - box.len }],
      );
      const leaf = sectionListDef(sectionOf(sectionId)?.type ?? "hero", generic(list))?.photo ?? "src";
      if (box.added > 0 && keepFocus) setFocusAfter({ k: "photo", sectionId, path: `${list}.${box.len}.${leaf}` }, { k: "add", sectionId, list }, { k: "handle", sectionId });
    }
    // 通知: 実際に入った数。上限のため入らなかった分(最初から上限を超えていた分 + 待っているあいだに空きが減った分)は、その数と理由を同じ通知で知らせる。1 枚も入らなければ「追加しました」とは出さない
    const n = photoAddNotice({ done: box.added, leftOut: files.length - take.length + (urls.length - box.added), failed, max: info.def.max, verb: "追加" });
    notify(n.text, n.undo ? { undo: true } : undefined);
  };

  const handleFiles = (target: { kind: "photo"; ref: PhotoRef } | { kind: "gallery"; sectionId: string; list: string }, all: File[], origin: Element | null = null) => {
    const files = all.filter(isImageFile);
    if (!files.length) return notify("画像ではありません");
    if (target.kind === "gallery") return void addGallery(target.sectionId, target.list, files, origin);
    // ギャラリーの写真の上に複数を落としたとき: 最初の 1 枚は差し替え、残りはその後ろに足す(1 手)
    const sec = sectionOf(target.ref.sectionId);
    const gallery = sec ? galleryItemOf(sec, target.ref.path) : null;
    startUpload(target.ref, gallery ? files : files.slice(0, 1), origin);
  };

  const pickFile = (t: NonNullable<typeof picking.current>) => {
    if (t.kind === "photo" && uploadAt(t.ref)?.up.error === null) return;
    picking.current = t;
    pickOrigin.current = document.activeElement;
    const el = input.current;
    if (!el) return;
    el.multiple = t.kind === "gallery";
    el.value = "";
    el.click(); // 押したときだけ開く(写真の面を押しても開かない)
  };

  const removePhotoAt = (r: PhotoRef) => {
    const sec = sectionOf(r.sectionId);
    const at = sec ? galleryItemOf(sec, r.path) : null;
    const info = at ? listInfo(r.sectionId, at.list) : undefined;
    const ok = at
      ? latest.current.ops.apply((d) => removeListItem(d, r.sectionId, at.list, at.index), null, [{ k: "list-remove", sectionId: r.sectionId, list: at.list, index: at.index }])
      : latest.current.ops.apply((d) => setSectionPhoto(d, r.sectionId, r.path, null), null, [{ k: "leaf", sectionId: r.sectionId }]);
    if (!ok) return;
    notify("写真を外しました", { undo: true });
    say("写真を外しました");
    setSelPhoto(null);
    if (at && info) {
      // ギャラリー: 隣の写真 → 空になったら「写真を追加」
      const leaf = r.path.slice(r.path.lastIndexOf(".") + 1);
      setFocusAfter(
        ...(info.count > 1 ? [{ k: "photo", sectionId: r.sectionId, path: `${at.list}.${Math.min(at.index, info.count - 2)}.${leaf}` } as const] : []),
        { k: "add", sectionId: r.sectionId, list: at.list },
        { k: "handle", sectionId: r.sectionId },
      );
    } else setFocusAfter({ k: "photo", sectionId: r.sectionId, path: r.path }, { k: "handle", sectionId: r.sectionId });
  };

  // ---- ドラッグ ----
  const scrollerOf = () => wrapperRef.current?.closest<HTMLElement>("[data-lp-canvas]") ?? null;

  const startItemDrag = (e: PointerEvent<HTMLElement>, ref: ItemRef) => {
    const root = wrapperRef.current;
    const scroller = scrollerOf();
    const info = listInfo(ref.sectionId, ref.list);
    if (!root || !scroller || !info || e.button !== 0) return;
    const sec = sectionEl(root, ref.sectionId);
    if (!sec) return;
    stopDrag.current?.();
    let target: number | null = null;
    const rectsOf = () => {
      const els = new Map<number, HTMLElement>();
      sec.querySelectorAll<HTMLElement>("[data-lp-item]").forEach((el) => {
        const p = parseItem(el.getAttribute("data-lp-item"));
        if (p && p.list === ref.list && !els.has(p.index)) els.set(p.index, el);
      });
      return Array.from({ length: info.count }, (_, i) => els.get(i) ?? null);
    };
    const srcEl = itemEl(root, ref);
    const text = srcEl?.textContent?.replace(/\s+/g, " ").trim().slice(0, 14) || `${info.def.label} ${ref.index + 1}`;
    stopDrag.current = runPointerDrag({
      start: { pointerId: e.pointerId, x: e.clientX, y: e.clientY, touch: e.pointerType !== "mouse" },
      handle: e.currentTarget,
      scroller,
      edge: 56,
      maxSpeed: 18,
      onStart: () => {
        dragging.current = true;
      },
      onMove: (x, y) => {
        const wr = root.getBoundingClientRect();
        const els = rectsOf();
        const rects = els.map((el) => (el ? clientRect(el) : null));
        if (rects.some((r) => r === null)) return;
        const ins = insertionFor(rects as NonNullable<(typeof rects)[number]>[], x, y);
        target = ins ? ins.index : null;
        const src = srcEl?.getBoundingClientRect();
        setDrag({
          kind: "item",
          src: src ? { x: src.left - wr.left, y: src.top - wr.top, w: src.width, h: src.height } : { x: 0, y: 0, w: 0, h: 0 },
          line: ins ? { x1: ins.x1 - wr.left, y1: ins.y1 - wr.top, x2: ins.x2 - wr.left, y2: ins.y2 - wr.top, vertical: ins.vertical } : null,
          ghost: { x: x - wr.left + 14, y: y - wr.top + 14, text },
        });
      },
      onDrop: () => {
        if (target === null) return;
        const to = finalIndex(ref.index, target);
        if (to !== ref.index && moveItemTo(ref, to)) {
          const moved = { ...ref, index: to };
          setSelItem(moved);
          setLanded(moved);
          setFocusAfter({ k: "item", ...moved, editable: false });
          window.setTimeout(() => setLanded((l) => (sameItem(l, moved) ? null : l)), 700);
        }
      },
      onCancel: () => undefined,
      onEnd: () => {
        dragging.current = false;
        stopDrag.current = null;
        setDrag(null);
      },
    });
  };

  const startSectionDrag = (e: PointerEvent<HTMLElement>, id: string) => {
    const root = wrapperRef.current;
    const scroller = scrollerOf();
    const cur = latest.current;
    const from = cur.doc.sections.findIndex((s) => s.id === id);
    if (!root || !scroller || from < 0 || e.button !== 0) return;
    stopDrag.current?.();
    const sec = cur.doc.sections[from];
    const many = cur.doc.sections.length >= 9;
    const start = { pointerId: e.pointerId, x: e.clientX, y: e.clientY, touch: e.pointerType !== "mouse" };
    let target: { index: number; y: number } | null = null;
    let handoff = false;
    stopDrag.current = runPointerDrag({
      start,
      handle: e.currentTarget,
      scroller,
      edge: 64,
      maxSpeed: 24,
      onStart: () => {
        if (many) {
          // 9 個以上: 並べ替えモード(1 行ずつに畳む)へ移る。掴んだ状態は、そちらが引き継ぐ
          handoff = true;
          cur.onGrab({ id, pointerId: start.pointerId, x: start.x, y: start.y, touch: start.touch });
          return;
        }
        dragging.current = true;
      },
      onMove: (x, y) => {
        if (handoff) return;
        const wr = root.getBoundingClientRect();
        const els = Array.from(root.querySelectorAll<HTMLElement>("[data-section-id]"));
        const rects = els.map(clientRect);
        target = nearestBoundary(rects, y, [from, from + 1]);
        const me = els[from]?.getBoundingClientRect();
        const variant = LP_SECTIONS[sec.type].variants.find((v) => v.id === sec.variant)?.label ?? "";
        setDrag({
          kind: "section",
          src: me ? { x: me.left - wr.left, y: me.top - wr.top, w: me.width, h: me.height } : { x: 0, y: 0, w: 0, h: 0 },
          line: target ? { x1: 0, x2: wr.width, y1: target.y - wr.top, y2: target.y - wr.top, vertical: false } : null,
          ghost: { x: x - wr.left + 14, y: y - wr.top + 14, text: `${LP_SECTIONS[sec.type].label}・${variant}` },
        });
      },
      onDrop: () => {
        if (handoff || !target) return;
        const to = finalIndex(from, target.index);
        if (to === from) return;
        const before = latest.current.doc;
        if (!latest.current.ops.moveTo(id, to)) return;
        const bgChanged = before.theme.layout === "parallax" && (from === 0 || to === 0);
        notify(`「${LP_SECTIONS[sec.type].label}」を ${to + 1} 番目へ移しました${bgChanged ? "。最初のセクションが変わったため、背景が変わります" : ""}`, { undo: true });
        say(`${LP_SECTIONS[sec.type].label}を ${to + 1} 番目へ移しました`);
        latest.current.ops.select(id, { scroll: true });
        setFocusAfter({ k: "handle", sectionId: id });
      },
      onCancel: () => undefined,
      onEnd: () => {
        dragging.current = false;
        stopDrag.current = null;
        setDrag(null);
      },
    });
  };

  // ---- イベント(枠で 1 か所に受ける) ----
  const hoverTimer = useRef<number | undefined>(undefined);
  const hoverWant = useRef<string | null>(null);
  useEffect(() => () => window.clearTimeout(hoverTimer.current), []);
  /** 項目の道具は、乗せて 150ms 待ってから出す。離れても 400ms は残す(道具へ動くあいだに消えないように) */
  const wantHoverItem = (next: ItemRef | null) => {
    const key = next ? `${next.sectionId}|${next.list}.${next.index}` : null;
    if (key === hoverWant.current) return;
    hoverWant.current = key;
    window.clearTimeout(hoverTimer.current);
    hoverTimer.current = window.setTimeout(() => setHoverItem((cur) => (sameItem(cur, next) ? cur : next)), next ? 150 : 400);
  };
  const moveRaf = useRef(0);
  const lastMove = useRef<{ x: number; y: number; target: Element } | null>(null);
  const hoverTick = () => {
    moveRaf.current = 0;
    const m = lastMove.current;
    if (!m || dragging.current) return;
    if (m.target.closest("[data-lp-tools]")) return; // 道具の上: そのまま
    const sec = m.target.closest<HTMLElement>("[data-section-id]");
    const sectionId = sec?.getAttribute("data-section-id") ?? null;
    if (!sec || !sectionId) {
      setHoverPhoto(null);
      return wantHoverItem(null);
    }
    const ph = pickAt(sec, "[data-lp-photo]", m.x, m.y);
    const next = ph ? { sectionId, path: ph.getAttribute("data-lp-photo")! } : null;
    setHoverPhoto((cur) => (samePhoto(cur, next) ? cur : next));
    if (sectionId !== latest.current.selectedId) return wantHoverItem(null);
    const it = pickAt(sec, "[data-lp-item]", m.x, m.y);
    const p = it ? parseItem(it.getAttribute("data-lp-item")) : null;
    wantHoverItem(p ? { sectionId, ...p } : null);
  };
  useEffect(() => () => cancelAnimationFrame(moveRaf.current), []);

  const onPointerMove = (e: PointerEvent<HTMLElement>) => {
    if (e.pointerType === "touch") return; // タッチは乗せられない(選んだときに出す)
    lastMove.current = { x: e.clientX, y: e.clientY, target: e.target as Element };
    if (!moveRaf.current) moveRaf.current = requestAnimationFrame(hoverTick);
  };
  const onPointerLeave = () => {
    lastMove.current = null;
    setHoverPhoto(null);
    wantHoverItem(null);
  };

  const onFocus = (e: React.FocusEvent<HTMLElement>) => {
    const t = e.target as HTMLElement;
    if (t.closest("[data-lp-tools]")) return;
    const sectionId = sectionIdOf(t);
    if (t.hasAttribute("data-lp-photo") && sectionId) setSelPhoto({ sectionId, path: t.getAttribute("data-lp-photo")! });
    else setSelPhoto(null);
    const it = t.closest("[data-lp-item]");
    const p = it ? parseItem(it.getAttribute("data-lp-item")) : null;
    if (it && p && sectionId) {
      setSelItem((cur) => (sameItem(cur, { sectionId, ...p }) ? cur : { sectionId, ...p }));
      setHoverItem(null);
      // キーボード(Tab)で入ったときも、そのセクションを選んだ状態にする(道具は、選んでいるセクションの中だけ)
      if (latest.current.selectedId !== sectionId) latest.current.ops.select(sectionId);
    } else if (!it) setSelItem(null);
  };

  const onClickCapture = (e: MouseEvent<HTMLElement>) => {
    const t = e.target as HTMLElement;
    if (t.closest("[data-lp-tools]")) return;
    const interactive = t.closest("[contenteditable], a, button, input, textarea, select, label");
    const sec = t.closest<HTMLElement>("[data-section-id]");
    if (!sec || interactive) return;
    const sectionId = sec.getAttribute("data-section-id")!;
    // 写真: 触れた(タップ・クリック)写真を選ぶ(ボタンが出る)。背景の写真など、ほかの要素に隠れた写真も、位置で見つける
    const ph = pickAt(sec, "[data-lp-photo]", e.clientX, e.clientY);
    if (ph) {
      ph.focus({ preventScroll: true });
      setSelPhoto({ sectionId, path: ph.getAttribute("data-lp-photo")! });
    } else setSelPhoto(null);
    // 項目: 余白のクリック・タップは、文字の欄に入らず、項目だけを選ぶ
    // (項目の中の写真に触れたときは、写真にフォーカスを置いたまま: 項目へ移すと、人物のカード・料金表の行の写真は選べず、「写真を外す」が出ない)
    const it = t.closest<HTMLElement>("[data-lp-item]");
    if (it && !(ph && it.contains(ph))) it.focus({ preventScroll: true });
    else if (!it) setSelItem(null);
  };

  const focusItemFrame = (r: { sectionId: string; list: string; index: number }) => {
    const root = wrapperRef.current;
    const el = root ? itemEl(root, r) : null;
    if (!el) return false;
    el.focus({ preventScroll: true });
    el.scrollIntoView({ block: "nearest" });
    return true;
  };

  const onKeyDownCapture = (e: KeyboardEvent<HTMLElement>) => {
    if (e.nativeEvent.isComposing || e.keyCode === 229) return; // 日本語入力の変換中は、何も扱わない
    const t = e.target as HTMLElement;
    const sectionId = sectionIdOf(t);
    if (!sectionId) return;
    const mod = e.metaKey || e.ctrlKey;
    const stop = () => {
      e.preventDefault();
      e.stopPropagation();
    };
    const typing = t.closest("[contenteditable], input, textarea, select");

    // 項目を足した直後(まだ何も変えていない)の、足した項目の欄の中の ⌘/Ctrl + Z: 欄には元に戻す履歴が無く、何も起きないので、文書の「元に戻す」(足したこと)へ渡す。
    // 1 文字でも入力した・ほかを変えた後は、これまでどおり(欄の「元に戻す」/ 欄の外は文書の「元に戻す」)。やり直し(Shift)・変換中は扱わない
    const fresh = justAdded.current;
    if (typing && mod && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "z") {
      if (fresh && fresh.sectionId === sectionId && latest.current.doc === fresh.doc && fresh.field !== null && fresh.field === t.closest("[contenteditable]")) {
        const info = listInfo(sectionId, fresh.list);
        stop();
        justAdded.current = null;
        if (info) {
          const name = `${info.def.label} ${fresh.index + 1}`;
          latest.current.ops.undoLast();
          say(`${name} の追加を元に戻しました`);
          setFocusAfter(...afterListShrinks(sectionId, fresh.list, fresh.index, info.count));
        }
        return;
      }
      justAdded.current = null;
    }

    // 文字を打っている間は、乗せているだけの項目の道具は、選んでいる項目に戻す
    if (typing && !mod && e.key.length === 1) setHoverItem(null);

    // 項目の枠
    const frame = t.hasAttribute("data-lp-item") ? parseItem(t.getAttribute("data-lp-item")) : null;
    if (frame) {
      const r = { sectionId, ...frame };
      const info = listInfo(sectionId, frame.list);
      if (!info || mod) return;
      if (e.altKey && (e.key === "ArrowUp" || e.key === "ArrowDown")) {
        stop();
        const to = frame.index + (e.key === "ArrowUp" ? -1 : 1);
        if (moveItemTo(r, to)) setFocusAfter({ k: "item", ...r, index: to, editable: false });
      } else if (e.key === "ArrowUp" || e.key === "ArrowDown") {
        stop();
        focusItemFrame({ ...r, index: frame.index + (e.key === "ArrowUp" ? -1 : 1) });
      } else if (e.key === "Enter" && !e.shiftKey && e.target === t) {
        stop();
        const f = t.querySelector<HTMLElement>("[contenteditable]");
        if (f) focusEnd(f);
      } else if (e.key === "+" || (e.key === "Enter" && e.shiftKey)) {
        stop();
        addAt(sectionId, frame.list, frame.index + 1);
      } else if (e.key === "Delete" || e.key === "Backspace") {
        stop();
        removeItemAt(r);
      } else if (e.key === "Escape") {
        stop();
        // 親の項目(入れ子のとき)→ セクションを選んだ状態
        const parent = /^(.*)\.(\d+)\.[^.]+$/.exec(frame.list);
        if (parent && focusItemFrame({ sectionId, list: parent[1], index: Number(parent[2]) })) return;
        t.blur();
        setSelItem(null);
        setHoverItem(null);
      }
      return;
    }

    // 写真
    if (t.hasAttribute("data-lp-photo")) {
      const ref = { sectionId, path: t.getAttribute("data-lp-photo")! };
      if (mod || e.altKey) return;
      if (e.key === "Enter" || e.key === " ") {
        stop();
        pickFile({ kind: "photo", ref });
      } else if ((e.key === "Delete" || e.key === "Backspace") && !t.hasAttribute("data-lp-photo-empty")) {
        stop();
        removePhotoAt(ref);
      } else if (e.key === "Escape") {
        stop();
        t.blur();
        setSelPhoto(null);
      }
      return;
    }

    // 文字の欄の中の Esc: 項目の枠へ(欄を出る)。項目の外の欄は、これまでどおり(欄を出る)
    if (e.key === "Escape" && !mod && t.closest("[contenteditable]")) {
      const it = t.closest<HTMLElement>("[data-lp-item]");
      if (it) {
        stop();
        it.focus({ preventScroll: true });
      }
    }
  };

  // ---- ファイルのドラッグ(キャンバス全体) ----
  const hasFiles = (e: DragEvent<HTMLElement>) => Array.from(e.dataTransfer?.types ?? []).includes("Files");
  const photoAtPoint = (x: number, y: number): PhotoRef | null => {
    const root = wrapperRef.current;
    if (!root) return null;
    // 道具(重ね描き)の下の面も拾う。いちばん上の要素は道具のボタンのことがあるため、重なる要素を順にたどる
    let sec: HTMLElement | null = null;
    for (const el of document.elementsFromPoint(x, y)) {
      sec = el.closest<HTMLElement>("[data-section-id]");
      if (sec) break;
    }
    const sectionId = sec?.getAttribute("data-section-id");
    const ph = sec && sectionId ? pickAt(sec, "[data-lp-photo]", x, y) : null;
    return ph && sectionId ? { sectionId, path: ph.getAttribute("data-lp-photo")! } : null;
  };
  const onDragOver = (e: DragEvent<HTMLElement>) => {
    if (!hasFiles(e)) return;
    e.preventDefault(); // ブラウザがそのファイルを開いて、編集画面から離れないように
    const hit = photoAtPoint(e.clientX, e.clientY);
    e.dataTransfer.dropEffect = hit ? "copy" : "none";
    const key = hit ? photoKey(hit) : null;
    setDropKey((cur) => (cur === key ? cur : key));
  };
  const onDragLeave = (e: DragEvent<HTMLElement>) => {
    if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
    setDropKey(null);
  };
  const onDrop = (e: DragEvent<HTMLElement>) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    setDropKey(null);
    const hit = photoAtPoint(e.clientX, e.clientY);
    if (!hit) return notify("写真の上に落としてください");
    handleFiles({ kind: "photo", ref: hit }, Array.from(e.dataTransfer.files));
  };

  // ---- 重ね描き ----
  const overlay = (
    <DirectOverlay
      photos={layout.photos}
      item={layout.item}
      chips={layout.chips}
      drag={drag}
      landed={layout.landed}
      announce={announce}
      touch={layout.touch}
      actions={{
        pickPhoto: (r) => pickFile({ kind: "photo", ref: r }),
        removePhoto: removePhotoAt,
        retryPhoto: (r) => {
          const hit = uploadAt(r);
          if (hit) retryUpload(hit.id);
        },
        moveItem: (r, delta) => {
          if (moveItemTo(r, r.index + delta)) setFocusAfter({ k: "item", ...r, index: r.index + delta, editable: false });
        },
        addBelow: (r) => addAt(r.sectionId, r.list, r.index + 1),
        removeItem: removeItemAt,
        selectParent: (r) => {
          const parent = /^(.*)\.(\d+)\.[^.]+$/.exec(r.list);
          if (parent) focusItemFrame({ sectionId: r.sectionId, list: parent[1], index: Number(parent[2]) });
        },
        startItemDrag,
        addItem: (c) => {
          if (c.photo) pickFile({ kind: "gallery", sectionId: c.sectionId, list: c.path });
          else addAt(c.sectionId, c.path, c.count);
        },
      }}
    >
      <input
        ref={input}
        type="file"
        accept={IMAGE_ACCEPT}
        className="hidden"
        tabIndex={-1}
        aria-hidden
        data-lp-file-input
        // 選ぶための click が、キャンバスの「選択を外す」へ伝わらないように(写真を選んだあとも、選んでいたセクションのまま)
        onClick={(e) => e.stopPropagation()}
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = "";
          const t = picking.current;
          picking.current = null;
          const origin = pickOrigin.current;
          pickOrigin.current = null;
          if (t && files.length) handleFiles(t, files, origin);
        }}
      />
    </DirectOverlay>
  );

  return { card: { onPointerMove, onPointerLeave, onFocus, onKeyDownCapture, onClickCapture }, canvas: { onDragOver, onDragLeave, onDrop }, overlay, startSectionDrag };
}
