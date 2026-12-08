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
import { addListItem, addListItems, listInstances, moveListItem, removeListItem, setSectionPhoto } from "@/lp/core/edit";
import { type AddChip, type Box, DirectOverlay, type DragVisual, type ItemRef, type ItemTool, type PhotoRef, type PhotoTool } from "./direct-overlay";
import { finalIndex, innermostAt, insertionFor, nearestBoundary, rectOf, toolbarPlace } from "./direct-geometry";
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

type Upload = { preview: string | null; error: string | null; file: File };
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
        const toolW = (hasParent ? size + 40 : 0) + size * 4 + 96 + 16;
        const toolH = size + 4;
        const at = toolbarPlace(rectOf(ir), { w: toolW, h: toolH }, rectOf(sr));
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
          showName: ir.width >= toolW + 110,
        };
      }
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
      const up = cur.uploads[key] ?? null;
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

  // ---- 項目の操作 ----
  // 操作のあとに、フォーカスを入れる項目(内容が変わって描き直されたあとに入れる)
  const pending = useRef<{ sectionId: string; list: string; index: number; editable: boolean } | null>(null);
  useLayoutEffect(() => {
    const p = pending.current;
    const root = wrapperRef.current;
    if (!p || !root) return;
    pending.current = null;
    const el = itemEl(root, p);
    if (!el) return;
    const editable = p.editable ? el.querySelector<HTMLElement>("[contenteditable]") : null;
    if (editable) focusEnd(editable);
    else el.focus({ preventScroll: true });
    el.scrollIntoView({ block: "nearest" });
  }, [doc]);

  const addAt = (sectionId: string, list: string, index: number) => {
    const info = listInfo(sectionId, list);
    if (!info || info.count >= info.def.max || !info.def.create) return;
    if (latest.current.ops.apply((d) => addListItem(d, sectionId, list, index))) {
      pending.current = { sectionId, list, index, editable: true };
      say(`${info.def.label} ${index + 1} を追加しました`);
    }
  };
  const removeItemAt = (r: ItemRef) => {
    const info = listInfo(r.sectionId, r.list);
    if (!info) return;
    const name = `${info.def.label} ${r.index + 1}`;
    if (!latest.current.ops.apply((d) => removeListItem(d, r.sectionId, r.list, r.index))) return;
    notify(`${name}を削除しました`, { undo: true });
    say(`${name}を削除しました`);
    setSelItem(null);
    setHoverItem(null);
    if (info.count > 1) pending.current = { sectionId: r.sectionId, list: r.list, index: Math.min(r.index, info.count - 2), editable: false };
  };
  const moveItemTo = (r: ItemRef, to: number) => {
    const info = listInfo(r.sectionId, r.list);
    if (!info || to < 0 || to >= info.count || to === r.index) return false;
    if (!latest.current.ops.apply((d) => moveListItem(d, r.sectionId, r.list, r.index, to))) return false;
    say(`${info.def.label} ${r.index + 1} を ${to + 1} 番目に移しました`);
    return true;
  };

  // ---- 写真の操作 ----
  const input = useRef<HTMLInputElement>(null);
  const picking = useRef<{ kind: "photo"; ref: PhotoRef } | { kind: "gallery"; sectionId: string; list: string } | null>(null);

  /** 写真が一覧の 1 項目そのもの(ギャラリー)なら、その場所 */
  const photoItemOf = (r: PhotoRef): { list: string; index: number } | null => {
    const s = sectionOf(r.sectionId);
    const m = /^(.*)\.(\d+)\.([^.]+)$/.exec(r.path);
    if (!s || !m) return null;
    return sectionListDef(s.type, generic(m[1]))?.photo === m[3] ? { list: m[1], index: Number(m[2]) } : null;
  };

  const startUpload = async (ref: PhotoRef, file: File, rest: File[] = []) => {
    const key = photoKey(ref);
    if (latest.current.uploads[key] && latest.current.uploads[key].error === null) return; // 保存中は、別の写真を受けない
    const preview = canPreview(file) ? URL.createObjectURL(file) : null;
    setUploads((u) => ({ ...u, [key]: { preview, error: null, file } }));
    const r = await uploadLpPhoto(latest.current.pageId, file);
    if ("error" in r) {
      setUploads((u) => ({ ...u, [key]: { preview, error: r.error, file } }));
      notify(`写真を保存できませんでした（${r.error}）`, { action: { label: "もう一度", run: () => void startUpload(ref, file, rest) }, ms: 8000 });
      return;
    }
    // 差し替え(1 回の差し替えが 1 手。まとめない: まとめると前の写真に戻れない)
    latest.current.ops.apply((d) => setSectionPhoto(d, ref.sectionId, ref.path, r.url));
    setUploads((u) => {
      const { [key]: gone, ...others } = u;
      if (gone?.preview) URL.revokeObjectURL(gone.preview);
      return others;
    });
    const at = photoItemOf(ref);
    if (rest.length && at) {
      // ギャラリーに複数を落としたとき: 最初の 1 枚は差し替え、残りはその後ろに足す
      await addGallery(ref.sectionId, at.list, rest, at.index + 1);
    }
  };

  /** ギャラリーに、複数の写真をまとめて足す(1 手) */
  const addGallery = async (sectionId: string, list: string, files: File[], at?: number) => {
    const info = listInfo(sectionId, list);
    if (!info) return;
    const room = info.def.max - info.count;
    if (room <= 0) return notify(`${info.def.max} 枚までです`);
    const take = files.slice(0, room);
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
    if (urls.length) {
      latest.current.ops.apply((d) => {
        const s = d.sections.find((x) => x.id === sectionId);
        const len = s ? (listInstances(s).find((l) => l.path === list)?.count ?? 0) : 0;
        return addListItems(d, sectionId, list, Math.min(at ?? len, len), urls.map((src) => ({ src, caption: "" })));
      });
    }
    if (failed) notify(`写真を保存できませんでした（${failed}）`);
    else if (take.length < files.length) notify(`${info.def.max} 枚までです。${take.length} 枚を追加しました`);
    else notify(`${urls.length} 枚の写真を追加しました`, { undo: true });
  };

  const handleFiles = (target: { kind: "photo"; ref: PhotoRef } | { kind: "gallery"; sectionId: string; list: string }, all: File[]) => {
    const files = all.filter(isImageFile);
    if (!files.length) return notify("画像ではありません");
    if (target.kind === "gallery") return void addGallery(target.sectionId, target.list, files);
    const [first, ...rest] = files;
    void startUpload(target.ref, first, photoItemOf(target.ref) ? rest : []);
  };

  const pickFile = (t: NonNullable<typeof picking.current>) => {
    if (t.kind === "photo" && latest.current.uploads[photoKey(t.ref)]?.error === null) return;
    picking.current = t;
    const el = input.current;
    if (!el) return;
    el.multiple = t.kind === "gallery";
    el.value = "";
    el.click(); // 押したときだけ開く(写真の面を押しても開かない)
  };

  const removePhotoAt = (r: PhotoRef) => {
    const at = photoItemOf(r);
    const ok = at ? latest.current.ops.apply((d) => removeListItem(d, r.sectionId, at.list, at.index)) : latest.current.ops.apply((d) => setSectionPhoto(d, r.sectionId, r.path, null));
    if (!ok) return;
    notify("写真を外しました", { undo: true });
    say("写真を外しました");
    setSelPhoto(null);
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
    const it = t.closest<HTMLElement>("[data-lp-item]");
    if (it) it.focus({ preventScroll: true });
    else setSelItem(null);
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
        if (moveItemTo(r, to)) pending.current = { ...r, index: to, editable: false };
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
          const up = latest.current.uploads[photoKey(r)];
          if (!up) return;
          void startUpload(r, up.file);
        },
        moveItem: (r, delta) => {
          if (moveItemTo(r, r.index + delta)) {
            pending.current = { ...r, index: r.index + delta, editable: false };
          }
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
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = "";
          const t = picking.current;
          picking.current = null;
          if (t && files.length) handleFiles(t, files);
        }}
      />
    </DirectOverlay>
  );

  return { card: { onPointerMove, onPointerLeave, onFocus, onKeyDownCapture, onClickCapture }, canvas: { onDragOver, onDragLeave, onDrop }, overlay, startSectionDrag };
}
