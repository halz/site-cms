// 顧客 CSV の取り込みで、各行を既存の顧客に照合する(LINE のユーザーID → 電話 → 名前)

import { looksGarbled } from "./csv-import";
import { normalizeName } from "./inventory";

export type ExistingCustomer = { id: number; name: string; phone: string | null; lineUserId: string | null };
export type ImportRowKey = { name: string; phone: string | null; lineUserId: string | null };

export const phoneDigits = (v: string | null | undefined) => (v ?? "").replace(/\D/g, "");

export class CustomerIndex<T extends ExistingCustomer> {
  private byLine = new Map<string, T>();
  private byPhone = new Map<string, T>();
  private byName = new Map<string, T[]>();
  constructor(list: T[]) {
    for (const c of list) this.add(c);
  }
  /** 取り込み中に作った・変えた顧客も同じ CSV の後の行から見つかるように入れ直す */
  add(c: T) {
    if (c.lineUserId) this.byLine.set(c.lineUserId, c);
    const p = phoneDigits(c.phone);
    if (p) this.byPhone.set(p, c);
    const k = normalizeName(c.name);
    const same = (this.byName.get(k) ?? []).filter((x) => x.id !== c.id);
    this.byName.set(k, [...same, c]);
  }
  line(id: string) {
    return this.byLine.get(id);
  }
  phone(p: string) {
    return this.byPhone.get(p);
  }
  name(n: string) {
    return this.byName.get(normalizeName(n)) ?? [];
  }
}

/**
 * - already: 同じ LINE のユーザーID の顧客がいる
 * - link: 見つかった顧客(または新規)に LINE を連携する
 * - conflict: 見つかった顧客が別の LINE と連携済み(上書きしない)
 * - none: 行に LINE のユーザーID が無い
 */
export type LinkAction = "already" | "link" | "conflict" | "none";

export function matchImportRow<T extends ExistingCustomer>(row: ImportRowKey, idx: CustomerIndex<T>): { hit: T | undefined; link: LinkAction } {
  if (row.lineUserId) {
    const linked = idx.line(row.lineUserId);
    if (linked) return { hit: linked, link: "already" };
  }
  const phone = phoneDigits(row.phone);
  const byPhone = phone ? idx.phone(phone) : undefined;
  // 名前だけで照合するのは同名が 1 人のときだけ。LINE を連携するなら、相手がまだ未連携のときだけ(同名の別人に付けないため)
  const sameName = idx.name(row.name);
  const byName = sameName.length === 1 && (!row.lineUserId || !sameName[0].lineUserId) ? sameName[0] : undefined;
  const hit = byPhone ?? byName;
  if (!row.lineUserId) return { hit, link: "none" };
  if (!hit || !hit.lineUserId) return { hit, link: "link" };
  return { hit, link: "conflict" };
}

/**
 * LINE のプロフィールで正しい表示名が取れたときのお名前。
 * お名前が LINE の表示名から作られたもの(previousLineName と同じ)か、化けているときだけ表示名に置き換える。
 * お店が付けた正しい名前はそのまま
 */
export function nameFromProfile(name: string, previousLineName: string | null, displayName: string | null): string {
  const d = displayName?.trim();
  if (!d) return name;
  if (name === previousLineName || looksGarbled(name)) return d;
  return name;
}
