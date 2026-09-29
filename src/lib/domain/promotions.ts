// セット価格プロモーション (mix & match) の適用ロジック。
// 会計画面(クライアント)とサーバーの両方で同じ関数を使い、表示と記録を一致させる。

export type PromoRule = {
  id: number;
  name: string;
  setPrice: number;
  /** スロットごとの対象メニューID。各スロットから1つずつ揃うと成立 */
  slots: number[][];
  startDate: string | null;
  endDate: string | null;
  active: boolean;
};

export type PromoLine = { key: number; menuId: number | null; amount: number };

export type AppliedPromo = {
  promotionId: number;
  name: string;
  /** 通常価格の合計 - セット価格 (正の値) */
  saving: number;
  lineKeys: number[];
};

export function isPromoAvailable(p: PromoRule, date: string): boolean {
  if (!p.active || p.slots.length === 0 || p.slots.some((s) => s.length === 0)) return false;
  if (p.startDate && date < p.startDate) return false;
  if (p.endDate && date > p.endDate) return false;
  return true;
}

/** 各スロットに別々の明細を割り当て、通常価格合計が最大になる組み合わせを探す */
function bestMatch(p: PromoRule, lines: PromoLine[]): { keys: number[]; total: number } | null {
  let best: { keys: number[]; total: number } | null = null;
  const used = new Set<number>();
  const picked: PromoLine[] = [];
  const walk = (slot: number) => {
    if (slot === p.slots.length) {
      const total = picked.reduce((a, l) => a + l.amount, 0);
      if (!best || total > best.total) best = { keys: picked.map((l) => l.key), total };
      return;
    }
    for (const l of lines) {
      if (used.has(l.key) || l.menuId == null || !p.slots[slot].includes(l.menuId)) continue;
      used.add(l.key);
      picked.push(l);
      walk(slot + 1);
      picked.pop();
      used.delete(l.key);
    }
  };
  walk(0);
  return best;
}

/**
 * 施術明細に適用できるセット割を、割引額の大きい順に重ならないよう適用する。
 * excludeIds はお客様の希望などで適用しないプロモーション。
 */
export function applyPromotions(
  lines: PromoLine[],
  rules: PromoRule[],
  date: string,
  excludeIds: number[] = [],
): AppliedPromo[] {
  const available = rules.filter((r) => isPromoAvailable(r, date) && !excludeIds.includes(r.id));
  const applied: AppliedPromo[] = [];
  let remaining = lines.filter((l) => l.menuId != null && l.amount > 0);

  for (let guard = 0; guard < 20; guard++) {
    let best: AppliedPromo | null = null;
    for (const r of available) {
      const m = bestMatch(r, remaining);
      if (!m) continue;
      const saving = m.total - r.setPrice;
      if (saving > 0 && (!best || saving > best.saving)) {
        best = { promotionId: r.id, name: r.name, saving, lineKeys: m.keys };
      }
    }
    if (!best) break;
    applied.push(best);
    const usedKeys = new Set(best.lineKeys);
    remaining = remaining.filter((l) => !usedKeys.has(l.key));
  }
  return applied;
}
