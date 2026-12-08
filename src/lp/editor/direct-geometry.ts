// 画面の上での直接編集(写真の差し替え・項目とセクションの並べ替え)の、位置の計算。DOM に触らない純関数
// (ブラウザの無い単体テストで確かめるため。DOM から取った四角(Rect)を渡して使う)

/** 四角(画面の座標。DOMRect から取る) */
export type Rect = { left: number; top: number; right: number; bottom: number };

export const rectOf = (r: { left: number; top: number; right: number; bottom: number }): Rect => ({ left: r.left, top: r.top, right: r.right, bottom: r.bottom });
export const widthOf = (r: Rect) => r.right - r.left;
export const heightOf = (r: Rect) => r.bottom - r.top;
export const areaOf = (r: Rect) => Math.max(0, widthOf(r)) * Math.max(0, heightOf(r));
export const containsPoint = (r: Rect, x: number, y: number) => x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;

/** 点から四角までの距離(中にあれば 0) */
export function distanceToRect(r: Rect, x: number, y: number): number {
  const dx = Math.max(r.left - x, 0, x - r.right);
  const dy = Math.max(r.top - y, 0, y - r.bottom);
  return Math.hypot(dx, dy);
}

/** 点を含む四角のうち、いちばん小さいもの(いちばん内側)の番号。無ければ -1 */
export function innermostAt(rects: Rect[], x: number, y: number): number {
  let best = -1;
  let bestArea = Infinity;
  rects.forEach((r, i) => {
    if (!containsPoint(r, x, y)) return;
    const a = areaOf(r);
    if (a < bestArea) {
      best = i;
      bestArea = a;
    }
  });
  return best;
}

/** 横にも並んでいるか(上下に半分以上重なる四角が、2 つ以上ある = グリッド・横に流す一覧) */
export function isGrid(rects: Rect[]): boolean {
  for (let i = 0; i < rects.length; i++) {
    for (let j = i + 1; j < rects.length; j++) {
      const a = rects[i];
      const b = rects[j];
      const overlap = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
      if (overlap > Math.min(heightOf(a), heightOf(b)) / 2) return true;
    }
  }
  return false;
}

/** 挿入線: 縦に並ぶ一覧は横線(vertical = false)、横にも並ぶ一覧は縦線(vertical = true) */
export type Insertion = { index: number; vertical: boolean; x1: number; y1: number; x2: number; y2: number };

/**
 * 一覧(rects = 一覧の順の四角)の、ポインタに近い挿入位置。index = 動かす前の並びでの位置(0 = 先頭、長さ = 末尾)。
 * ポインタにいちばん近い四角の、前か後ろ(縦の一覧は上半分・下半分、グリッドは左半分・右半分)
 */
export function insertionFor(rects: Rect[], x: number, y: number): Insertion | null {
  if (!rects.length) return null;
  let k = 0;
  let best = Infinity;
  rects.forEach((r, i) => {
    const d = distanceToRect(r, x, y);
    // 同じ距離(中にある・同じ段)は、中心に近いほう
    const c = Math.hypot((r.left + r.right) / 2 - x, (r.top + r.bottom) / 2 - y) * 1e-6;
    if (d + c < best) {
      best = d + c;
      k = i;
    }
  });
  const r = rects[k];
  const vertical = isGrid(rects);
  const before = vertical ? x < (r.left + r.right) / 2 : y < (r.top + r.bottom) / 2;
  const index = before ? k : k + 1;
  return vertical
    ? { index, vertical, x1: before ? r.left : r.right, y1: r.top, x2: before ? r.left : r.right, y2: r.bottom }
    : { index, vertical, x1: r.left, y1: before ? r.top : r.bottom, x2: r.right, y2: before ? r.top : r.bottom };
}

/** 「動かす前の並びでの挿入位置」を、動かしたあとの位置(moveListItem の to)にする。同じ位置なら from のまま */
export const finalIndex = (from: number, insertAt: number) => (insertAt > from ? insertAt - 1 : insertAt);

/** ドラッグの開始のしきい値(マウス 4px / タッチ 6px)を超えたか */
export const dragStarted = (dx: number, dy: number, touch: boolean) => Math.hypot(dx, dy) >= (touch ? 6 : 4);

/**
 * 端での自動スクロールの速さ(px / フレーム。上は負)。端から edge(px)の中に入ったら、端に近いほど速く、最大 max。
 * 端の外へ出ても max
 */
export function autoScrollSpeed(pointerY: number, top: number, bottom: number, edge: number, max: number): number {
  if (pointerY < top + edge) return -Math.round(max * Math.min(1, (top + edge - pointerY) / edge));
  if (pointerY > bottom - edge) return Math.round(max * Math.min(1, (pointerY - (bottom - edge)) / edge));
  return 0;
}

/** ポインタが四角の外へ margin(px)以上出たか(ドラッグをやめる判定) */
export const outsideBy = (r: Rect, x: number, y: number, margin: number) => x < r.left - margin || x > r.right + margin || y < r.top - margin || y > r.bottom + margin;

/**
 * 道具の置き場を決める枠: セクションの四角のうち、スクロールする枠の中で実際に見えている部分(上端・下端)。
 * セクションの上端が画面の上にはみ出していても、見えている範囲で上・下を決める(上端の項目の道具が、上のバーの下に隠れないように)。
 * scroller が無い(測れない)ときはセクションのまま
 */
export function visibleFrame(section: Rect, scroller: Rect | null): Rect {
  if (!scroller) return section;
  return { left: section.left, right: section.right, top: Math.max(section.top, scroller.top), bottom: Math.min(section.bottom, scroller.bottom) };
}

/** 2 つの四角が、margin(px)ぶん広げても重なるか */
export const overlaps = (a: Rect, b: Rect, margin = 0) => a.left - margin < b.right && a.right + margin > b.left && a.top - margin < b.bottom && a.bottom + margin > b.top;

/** 「＋ 追加」の置き場(中心 x・上端 y)から、占める四角を見積もる(幅は文字数から。実測の前に、道具と重なるかを決めるため、やや大きめに) */
export function chipRect(cx: number, y: number, chars: number, h: number): Rect {
  const w = 56 + chars * 14 + 72;
  return { left: cx - w / 2, right: cx + w / 2, top: y, bottom: y + h };
}

/** 道具(ボタンの帯)の置き場: 対象の四角の上の外側(4px 上)・右端に揃える。上にスペースが無い(frame の上端から 8px 未満)なら下の外側。下にも収まらなければ、項目の内側の、frame の上端のすぐ下。幅が frame を超えるなら右端に合わせる */
export function toolbarPlace(target: Rect, tool: { w: number; h: number }, frame: Rect, gap = 4): { left: number; top: number; flipped: boolean } {
  const above = target.top - gap - tool.h;
  const flipped = above < frame.top + 8;
  let top = above;
  if (flipped) {
    top = target.bottom + gap;
    // 下にも収まらない(背の高い項目で、上端は見える範囲の上・下端は下に出ている)なら、項目の内側の、見える範囲の上端のすぐ下
    if (top + tool.h > frame.bottom - 4) top = Math.min(Math.max(target.top + gap, frame.top + 4), Math.max(frame.top + 4, frame.bottom - tool.h - 4));
  }
  const left = Math.max(frame.left + 4, Math.min(target.right - tool.w, frame.right - tool.w - 4));
  return { left, top, flipped };
}

/**
 * 太字・リンクの道具とリンクのポップオーバーの置き場(実測した大きさ size を、見えている範囲 frame の内側に置く)。
 * 左右: 対象の中心に合わせ、frame の内側(pad)に収める。
 * 上下: preferBelow(タッチ)なら対象の下、そうでなければ上を先に試し、収まらなければ反対側。どちらにも収まらなければ、frame の内側に押し込む(対象に重なってよい)。
 * 「収まる」= 置いたあとの上端・下端が、frame の上下端から pad 以上内側。fits = 置いたあとの全体が frame の上下に収まっている(false ならスクロールで見せる)
 */
export function placeFloating(target: Rect, size: { w: number; h: number }, frame: Rect, preferBelow: boolean, gap = 8, pad = 4): { left: number; top: number; side: "below" | "above" | "inside"; fits: boolean } {
  const left = Math.max(frame.left + pad, Math.min(frame.right - size.w - pad, (target.left + target.right) / 2 - size.w / 2));
  const below = target.bottom + gap;
  const above = target.top - gap - size.h;
  // 収まる = 上端・下端の両方が frame の内側(選んだ文字が見える範囲の外にあるときは、上に出しても下端が範囲を越える)
  const within = (top: number) => top >= frame.top + pad && top + size.h <= frame.bottom - pad;
  const fitsBelow = within(below);
  const fitsAbove = within(above);
  const order: ("below" | "above")[] = preferBelow ? ["below", "above"] : ["above", "below"];
  for (const side of order) {
    if (side === "below" ? fitsBelow : fitsAbove) return { left, top: side === "below" ? below : above, side, fits: true };
  }
  const want = preferBelow ? below : above;
  const top = Math.max(frame.top + pad, Math.min(want, frame.bottom - size.h - pad));
  return { left, top, side: "inside", fits: top >= frame.top && top + size.h <= frame.bottom };
}

/**
 * 縦に積んだ並び(セクション)の境目のうち、ポインタに近いもの。index = 0(先頭の上)〜 長さ(末尾の下)。
 * exclude の境目は選ばない(掴んだものの前後 = 動かしても同じ位置)。y = 線を引く位置
 */
export function nearestBoundary(rects: Rect[], y: number, exclude: number[]): { index: number; y: number } | null {
  if (!rects.length) return null;
  let best: { index: number; y: number } | null = null;
  for (let i = 0; i <= rects.length; i++) {
    if (exclude.includes(i)) continue;
    const at = i === 0 ? rects[0].top : i === rects.length ? rects[i - 1].bottom : (rects[i - 1].bottom + rects[i].top) / 2;
    if (!best || Math.abs(at - y) < Math.abs(best.y - y)) best = { index: i, y: at };
  }
  return best;
}
