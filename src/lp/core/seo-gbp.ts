// Google ビジネスプロフィールと同じ表記かの確認の記録(P9b)。サイトの設定に { at, key, none } で持つ。純粋な処理だけ
import { shortHash } from "./seo-head";

/**
 * 確認の記録。at = 確認した日時(ISO) / key = 確認したときの店名・住所・電話の短い目印 / none = 「ビジネスプロフィールを使っていません」
 * 店舗情報が変わると key が合わなくなり、自動で「要改善」に戻る(none のときは店舗情報が変わっても戻らない)
 */
export type GbpCheck = { at: string; key: string; none: boolean };

const squash = (s: string) => s.normalize("NFKC").replace(/\s+/g, " ").trim();

/** 店名・住所・電話の目印(空白や全角・半角の違いでは変わらない) */
export function gbpKey(shop: { name: string; address: string; phone: string }): string {
  return shortHash([shop.name, shop.address, shop.phone.replace(/[^\d+]/g, "")].map(squash).join("\n"));
}

/** 保存値から読む。壊れた値は null(未確認) */
export function normalizeGbpCheck(v: unknown): GbpCheck | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  const at = typeof o.at === "string" && !Number.isNaN(Date.parse(o.at)) ? o.at : "";
  const key = typeof o.key === "string" && /^[a-z0-9]{1,16}$/.test(o.key) ? o.key : "";
  const none = o.none === true;
  if (!at || (!key && !none)) return null;
  return { at, key: none ? "" : key, none };
}

/** 確認が済んでいるか: 「使っていません」か、今の店舗情報の目印と同じ */
export function gbpConfirmed(check: GbpCheck | null, shop: { name: string; address: string; phone: string }): "ok" | "unchecked" | "changed" {
  if (!check) return "unchecked";
  if (check.none) return "ok";
  return check.key === gbpKey(shop) ? "ok" : "changed";
}
