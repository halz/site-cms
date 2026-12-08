"use client";

// 画面の上での直接編集の道具の「見た目」(写真のボタン・項目の道具・「＋ 追加」・ドラッグの表示)。
// LP の上に 1 枚だけ重ねる層(Canvas の中)に描く。道具だけ pointer-events: auto。どの道具も、押してもフォーカスと文字の選択範囲を奪わない
// (mousedown の既定の動きを止める。文字を入力している最中に道具を押しても、入力が途切れないように)。
// 位置の計算とイベントは direct-edit.tsx。ここは渡された値を描くだけ

import type { PointerEvent as ReactPointerEvent, ReactNode } from "react";
import { CameraIcon, ChevronDown, ChevronUp, PlusIcon, TrashIcon } from "@/lp/host/ui";

export type Box = { x: number; y: number; w: number; h: number };
export type ItemRef = { sectionId: string; list: string; index: number };
export type PhotoRef = { sectionId: string; path: string };

/** 写真の道具 1 つ分 */
export type PhotoTool = PhotoRef & {
  key: string;
  label: string;
  box: Box;
  empty: boolean;
  /** 領域が大きい(メインビジュアルの背景など): ボタンは中央でなく右下 */
  large: boolean;
  state: "idle" | "hover" | "selected";
  /** 保存中・失敗(選んだ写真の控え) */
  upload: { preview: string | null; error: string | null } | null;
  /** ファイルをドラッグして、この写真の上に来ている */
  dropping: boolean;
};

export type ItemTool = {
  ref: ItemRef;
  box: Box;
  /** 道具の置き場(重ねる層の右端からの距離と、上端からの距離。道具は右端に揃え、幅は中身で決まる) */
  place: { right: number; top: number };
  /** 項目の呼び名(「ステップ」)と、親の項目の呼び名(入れ子のとき「カテゴリ」) */
  label: string;
  parentLabel: string | null;
  count: number;
  max: number;
  /** 選んでいる(フォーカスがある)項目。乗せているだけなら false */
  selected: boolean;
  /** 道具のボタンの大きさ(px) */
  size: number;
  /** 名前の表示(「ステップ 2 / 4」)を出す余裕があるか */
  showName: boolean;
  /** 狭い幅: 文字つきのボタン(「カテゴリ ▸」「下に追加」)を、アイコンだけにして、帯が画面の幅に収まるようにする */
  compact: boolean;
};

export type AddChip = { key: string; sectionId: string; path: string; label: string; count: number; max: number; cx: number; y: number; photo: boolean; busy: boolean };

export type DragVisual = {
  kind: "item" | "section";
  src: Box;
  /** 挿入線(重ねる層の座標)。縦の線は vertical */
  line: { x1: number; y1: number; x2: number; y2: number; vertical: boolean } | null;
  ghost: { x: number; y: number; text: string };
};

export type DirectActions = {
  pickPhoto: (t: PhotoRef) => void;
  removePhoto: (t: PhotoRef) => void;
  retryPhoto: (t: PhotoRef) => void;
  moveItem: (r: ItemRef, delta: -1 | 1) => void;
  addBelow: (r: ItemRef) => void;
  removeItem: (r: ItemRef) => void;
  selectParent: (r: ItemRef) => void;
  startItemDrag: (e: ReactPointerEvent<HTMLElement>, r: ItemRef) => void;
  addItem: (c: AddChip) => void;
};

/** 道具を押しても、フォーカス・選択範囲を動かさない(入力が途切れないように)。押したことは、親の「選択を外す」へ伝えない */
const keep = {
  onMouseDown: (e: { preventDefault: () => void }) => e.preventDefault(),
  onClick: (e: { stopPropagation: () => void }) => e.stopPropagation(),
};

// 道具は、LP の上に重ねる白いカード(管理画面が暗い配色でも、同じ見た目。文字は #16181d・補足は #5b6068)
const toolBtn = "lp-tool-btn text-[#16181d] hover:bg-[#eceef1]";

export function GripIcon({ className = "size-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" className={className} fill="currentColor" aria-hidden>
      {[4, 8, 12].map((y) => [5.5, 10.5].map((x) => <circle key={`${x}-${y}`} cx={x} cy={y} r="1.1" />))}
    </svg>
  );
}

const css = (b: Box) => ({ left: b.x, top: b.y, width: b.w, height: b.h });

export function DirectOverlay({
  photos,
  item,
  chips,
  drag,
  landed,
  announce,
  actions,
  touch,
  children,
}: {
  photos: PhotoTool[];
  item: ItemTool | null;
  chips: AddChip[];
  drag: DragVisual | null;
  /** 並べ替えを終えたばかりの項目(少しだけ強調する) */
  landed: Box | null;
  announce: string;
  actions: DirectActions;
  touch: boolean;
  children?: ReactNode;
}) {
  return (
    <div className="pointer-events-none absolute inset-0 z-40 font-sans" data-lp-overlay>
      {/* 項目の枠にフォーカスが入ったときの読み上げ(aria-describedby) */}
      <p id="lp-item-help" className="sr-only">
        上下の矢印で前後の項目へ。Alt と上下の矢印で並べ替え。Enter で入力。Delete で削除。プラスで下に追加。Esc で戻る。
      </p>
      <div aria-live="polite" className="sr-only">
        {announce}
      </div>
      {photos.map((p) => (
        <PhotoToolView key={p.key} t={p} actions={actions} touch={touch} />
      ))}
      {landed && <div className="absolute rounded-md outline-3 outline-primary" style={{ left: landed.x - 3, top: landed.y - 3, width: landed.w + 6, height: landed.h + 6 }} />}
      {chips.map((c) => (
        <AddChipView key={c.key} c={c} actions={actions} touch={touch} />
      ))}
      {/* 項目の道具は、「＋ 追加」や写真の道具より前(後に描く)。選んだ項目の道具は、いつも全部押せる */}
      {item && <ItemToolView t={item} actions={actions} />}
      {drag && <DragView d={drag} />}
      {children}
    </div>
  );
}

// ---- 写真 ----

function PhotoToolView({ t, actions, touch }: { t: PhotoTool; actions: DirectActions; touch: boolean }) {
  const busy = t.upload !== null && t.upload.error === null;
  const failed = t.upload?.error != null;
  const small = t.box.w < 170 || t.box.h < 96;
  const selected = t.state === "selected";
  const showCurtain = t.state === "hover" && !busy && !t.empty;
  const btnH = touch ? "h-11" : "h-9";
  const label = busy ? "保存中…" : t.empty ? "写真を選ぶ" : "写真を変える";
  const place = t.large ? "absolute right-3 bottom-3" : "absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2";
  return (
    <div className="absolute" style={css(t.box)} data-lp-photo-tool={t.path}>
      {t.upload?.preview && !t.large && (
        // eslint-disable-next-line @next/next/no-img-element -- 選んだ写真の控え(blob:)。保存できたら本物の写真に替わる
        <img src={t.upload.preview} alt="" className="absolute inset-0 size-full rounded-[inherit] object-cover" onError={(e) => (e.currentTarget.hidden = true)} />
      )}
      {showCurtain && <div className="absolute inset-0 bg-[rgb(22_24_29/0.45)]" />}
      {t.empty && !busy && <div className="absolute inset-1 rounded-lg border-2 border-dashed border-[rgb(65_36_251/0.6)]" />}
      {selected && <div className="absolute inset-0 outline-2 -outline-offset-2 outline-primary" style={{ boxShadow: "inset 0 0 0 4px #fff" }} />}
      {t.dropping && (
        <div className="absolute inset-0 flex items-center justify-center bg-[rgb(22_24_29/0.45)] outline-2 -outline-offset-4 outline-white [outline-style:dashed]">
          <span className="rounded-full bg-white px-3 py-1 text-[13px] text-[#16181d]">ここに置くと差し替えます</span>
        </div>
      )}
      {busy && <div className="lp-progress absolute inset-x-0 bottom-0 h-[3px] bg-primary/20" />}
      {!t.dropping && (
        <div className={`pointer-events-none ${place} flex items-center gap-1.5`}>
          <button
            type="button"
            data-lp-tools
            {...keep}
            disabled={busy}
            aria-label={`${label}${t.label ? `（${t.label}）` : ""}`}
            onClick={(e) => {
              e.stopPropagation();
              actions.pickPhoto(t);
            }}
            className={`pointer-events-auto inline-flex ${btnH} items-center justify-center gap-1.5 rounded-full bg-white text-[13px] font-medium text-[#16181d] shadow-overlay hover:bg-[#f2f2f4] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-80 ${small ? (touch ? "w-11" : "w-9") : "px-4"}`}
          >
            <CameraIcon className="size-4" />
            {!small && label}
          </button>
        </div>
      )}
      {selected && !t.empty && !busy && (
        <button
          type="button"
          data-lp-tools
          {...keep}
          aria-label={`写真を外す${t.label ? `（${t.label}）` : ""}`}
          title="写真を外す"
          onClick={(e) => {
            e.stopPropagation();
            actions.removePhoto(t);
          }}
          className={`pointer-events-auto absolute top-2 right-2 inline-flex ${touch ? "size-11" : "size-8"} items-center justify-center rounded-full bg-white text-[#16181d] shadow-overlay hover:bg-[#f2f2f4] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary`}
        >
          <TrashIcon className="size-4" />
        </button>
      )}
      {failed && small && (
        // 小さい写真(丸い小さな写真など)は、赤い帯を出すと「写真を変える」「写真を外す」を隠すので、印だけ出す。文言と「もう一度」は下の知らせに出る
        <span
          className="pointer-events-none absolute top-0 left-0 inline-flex size-5 -translate-x-1/4 -translate-y-1/4 items-center justify-center rounded-full bg-[#dc2626] text-[12px] leading-none font-bold text-white shadow-overlay"
          data-lp-photo-failed
          title={`写真を保存できませんでした: ${t.upload?.error}`}
        >
          !
        </span>
      )}
      {failed && !small && (
        <div className="pointer-events-auto absolute inset-x-0 bottom-0 flex flex-wrap items-center gap-2 bg-white px-3 py-2 text-[12px] text-[#dc2626] shadow-overlay" data-lp-tools role="alert" {...keep}>
          <span className="min-w-0 flex-1">写真を保存できませんでした: {t.upload?.error}</span>
          <button type="button" className="inline-flex h-8 items-center rounded-full border border-[#dc2626] px-3 text-[#dc2626] hover:bg-[#fef2f2] touch:h-11" onClick={() => actions.retryPhoto(t)}>
            もう一度
          </button>
        </div>
      )}
    </div>
  );
}

// ---- 項目 ----

function ItemToolView({ t, actions }: { t: ItemTool; actions: DirectActions }) {
  const { ref } = t;
  const full = t.count >= t.max;
  const b = t.box;
  const frame = `absolute rounded-[6px] ${t.selected ? "outline-[1.5px] outline-[#4124fb]" : "outline-[1.5px] outline-[rgb(65_36_251/0.55)]"} [outline-style:dashed] outline-offset-[3px]`;
  return (
    <>
      <div className={frame} style={css(b)} />
      <div
        role="toolbar"
        aria-label={`${t.label} ${ref.index + 1} の道具`}
        data-lp-tools
        data-lp-item-tools={`${ref.list}.${ref.index}`}
        {...keep}
        className="pointer-events-auto absolute flex items-center rounded-xl bg-white px-1 text-[#16181d] shadow-overlay"
        style={{ right: t.place.right, top: t.place.top, height: t.size + 4 }}
      >
        {t.parentLabel && (
          <button type="button" className={`${toolBtn} ${t.compact ? "" : "!w-auto gap-0.5 px-2"} text-[12px]`} onClick={() => actions.selectParent(ref)} aria-label={`${t.parentLabel}を選ぶ`} title={`${t.parentLabel}を選ぶ`}>
            {t.compact ? "▸" : `${t.parentLabel} ▸`}
          </button>
        )}
        <span
          role="presentation"
          aria-hidden
          tabIndex={-1}
          title="ドラッグして並べ替え"
          onPointerDown={(e) => actions.startItemDrag(e, ref)}
          className={`${toolBtn} cursor-grab touch-none select-none active:cursor-grabbing`}
        >
          <GripIcon />
        </span>
        <button type="button" className={toolBtn} disabled={ref.index === 0} aria-label={`${t.label} ${ref.index + 1} を上へ`} title="上へ" onClick={() => actions.moveItem(ref, -1)}>
          <ChevronUp className="size-4" />
        </button>
        <button type="button" className={toolBtn} disabled={ref.index >= t.count - 1} aria-label={`${t.label} ${ref.index + 1} を下へ`} title="下へ" onClick={() => actions.moveItem(ref, 1)}>
          <ChevronDown className="size-4" />
        </button>
        <span className="mx-1 h-5 w-px bg-[#d7dae0]" aria-hidden />
        <button
          type="button"
          className={`${toolBtn} ${t.compact ? "" : "!w-auto gap-1 px-2.5"} text-[12px] font-medium`}
          disabled={full}
          title={full ? `${t.max} 件までです` : "下に追加"}
          aria-label={full ? `${t.max} 件までです` : `${t.label} ${ref.index + 1} の下に追加`}
          onClick={() => actions.addBelow(ref)}
        >
          <PlusIcon className="size-3" />
          {!t.compact && "下に追加"}
        </button>
        <button type="button" className="lp-tool-btn text-[#dc2626] hover:bg-[#eceef1]" aria-label={`${t.label} ${ref.index + 1} を削除`} title="削除" onClick={() => actions.removeItem(ref)}>
          <TrashIcon className="size-4" />
        </button>
        {t.showName && (
          <span className="ml-1 px-1 text-[12px] whitespace-nowrap text-[#5b6068] tabular-nums">
            {t.label} {ref.index + 1} / {t.count}
          </span>
        )}
      </div>
    </>
  );
}

// ---- 一覧の末尾の「＋ 追加」 ----

function AddChipView({ c, actions, touch }: { c: AddChip; actions: DirectActions; touch: boolean }) {
  const full = !c.photo && c.count >= c.max;
  const text = full ? `${c.max} 件までです` : c.photo ? `${c.label}を追加（複数可）` : `${c.label}を追加`;
  return (
    <button
      type="button"
      data-lp-tools
      data-lp-add={c.path}
      {...keep}
      disabled={full || c.busy}
      onClick={(e) => {
        e.stopPropagation(); // keep の stopPropagation を上書きしているので、ここでも止める(キャンバスの「選択を外す」へ伝えない)
        actions.addItem(c);
      }}
      className={`pointer-events-auto absolute inline-flex -translate-x-1/2 items-center gap-1.5 rounded-full border-[1.5px] border-dashed border-[#4124fb] bg-white/95 px-4 text-[13px] font-medium whitespace-nowrap text-[#16181d] max-w-[calc(100%-16px)] shadow-raised hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60 ${touch ? "h-11" : "h-8"}`}
      style={{ left: c.cx, top: c.y }}
    >
      <PlusIcon className="size-3 shrink-0" />
      <span className="min-w-0 truncate">{c.busy ? "保存中…" : text}</span>
      {!full && !c.busy && <span className="shrink-0 text-[12px] text-[#5b6068] tabular-nums">（{c.count} / {c.max}）</span>}
    </button>
  );
}

// ---- ドラッグ中の表示 ----

function DragView({ d }: { d: DragVisual }) {
  const l = d.line;
  return (
    <>
      <div className="absolute rounded-md border-2 border-dashed border-primary bg-white/60" style={css(d.src)} />
      {l && (
        <>
          {/* 挿入線: 白の縁 + 3px(セクションは 4px)の線 + 両端の丸 */}
          <div
            className="absolute bg-primary"
            style={
              l.vertical
                ? { left: l.x1 - 1.5, top: l.y1, width: 3, height: l.y2 - l.y1, boxShadow: "0 0 0 1px #fff" }
                : { left: l.x1, top: l.y1 - (d.kind === "section" ? 2 : 1.5), width: l.x2 - l.x1, height: d.kind === "section" ? 4 : 3, boxShadow: "0 0 0 1px #fff" }
            }
          />
          {[[l.x1, l.y1], [l.x2, l.y2]].map(([x, y], i) => (
            <span key={i} className="absolute size-2 rounded-full bg-primary" style={{ left: x - 4, top: y - 4, boxShadow: "0 0 0 1px #fff" }} />
          ))}
          {d.kind === "section" && (
            <span className="absolute -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary px-3 py-1 text-[12px] text-primary-foreground shadow-primary" style={{ left: (l.x1 + l.x2) / 2, top: l.y1 }}>
              ここへ移動
            </span>
          )}
        </>
      )}
      <div
        className="absolute flex h-11 items-center gap-2 rounded-lg bg-white px-3 text-[14px] text-[#16181d] shadow-overlay"
        style={{ left: d.ghost.x, top: d.ghost.y, width: d.kind === "section" ? 240 : 200 }}
      >
        <GripIcon className="size-4 shrink-0 text-[#5b6068]" />
        <span className="truncate">{d.ghost.text}</span>
      </div>
    </>
  );
}
