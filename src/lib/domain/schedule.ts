export type Slot = { id?: number; startMin: number; endMin: number };

export function overlaps(a: Slot, b: Slot): boolean {
  return a.startMin < b.endMin && b.startMin < a.endMin;
}

/** 新しい予約枠と重なる既存予約を返す(自分自身 excludeId は除外) */
export function findConflicts<T extends Slot>(existing: T[], candidate: Slot, excludeId?: number): T[] {
  return existing.filter((e) => e.id !== excludeId && overlaps(e, candidate));
}

export type Laid<T> = T & { lane: number; lanes: number };

/**
 * タイムライン表示用に、重なり合う予約を横に並べるための列(lane)を割り当てる。
 * ワンオペでも「前の方の放置時間中に次の方を入れる」ケースがあるため重なりを表示できるようにする。
 */
export function layoutLanes<T extends Slot>(items: T[]): Laid<T>[] {
  const sorted = [...items].sort((a, b) => a.startMin - b.startMin || a.endMin - b.endMin);
  const result: Laid<T>[] = [];
  let cluster: Laid<T>[] = [];
  let clusterEnd = -1;
  const laneEnds: number[] = [];

  const flush = () => {
    const lanes = Math.max(1, ...cluster.map((c) => c.lane + 1));
    for (const c of cluster) c.lanes = lanes;
    result.push(...cluster);
    cluster = [];
    laneEnds.length = 0;
  };

  for (const item of sorted) {
    if (item.startMin >= clusterEnd && cluster.length) flush();
    let lane = laneEnds.findIndex((end) => end <= item.startMin);
    if (lane === -1) {
      lane = laneEnds.length;
      laneEnds.push(item.endMin);
    } else {
      laneEnds[lane] = item.endMin;
    }
    cluster.push({ ...item, lane, lanes: 1 });
    clusterEnd = Math.max(clusterEnd, item.endMin);
  }
  if (cluster.length) flush();
  return result;
}

/** 営業時間内の空き時間帯を返す */
export function freeRanges(busy: Slot[], openMin: number, closeMin: number): Slot[] {
  const sorted = [...busy].sort((a, b) => a.startMin - b.startMin);
  const free: Slot[] = [];
  let cursor = openMin;
  for (const b of sorted) {
    if (b.startMin > cursor) free.push({ startMin: cursor, endMin: Math.min(b.startMin, closeMin) });
    cursor = Math.max(cursor, b.endMin);
    if (cursor >= closeMin) break;
  }
  if (cursor < closeMin) free.push({ startMin: cursor, endMin: closeMin });
  return free.filter((f) => f.endMin > f.startMin);
}

/**
 * 候補枠の時間帯で、候補を含めて同時に進行する予約の最大数。
 * ワンオペでもカラーの放置時間などで最大2名まで並行できるため、上限チェックに使う。
 */
export function peakConcurrency(existing: Slot[], candidate: Slot, excludeId?: number): number {
  const others = existing.filter((e) => e.id !== excludeId && overlaps(e, candidate));
  // 区間の開始点でのみ同時数が増えるので、候補の開始と各予約の開始時点を調べれば十分
  const points = [candidate.startMin, ...others.map((o) => o.startMin)].filter(
    (t) => t >= candidate.startMin && t < candidate.endMin,
  );
  let peak = 1;
  for (const t of points) {
    const n = 1 + others.filter((o) => o.startMin <= t && t < o.endMin).length;
    peak = Math.max(peak, n);
  }
  return peak;
}
