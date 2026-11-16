// SMS(SMSLINK の API 版 CPaaS NOW)の番号・文字数・通数。DB には触らない純関数
// 仕様: https://api-docs.cpaasnow.com/ (SMS配信登録)

import type { SmsStatus } from "@/db/schema";

/** 本文の上限(UTF-16 のコードユニット数。改行は CRLF に変換されて 2 文字) */
export const SMS_MAX_LENGTH = 660;

/**
 * 送れる携帯番号に直す(全角・ハイフン・空白・+81 を整える)。携帯の番号でなければ null。
 * 060 / 070 / 080 / 090 で始まる 11 桁(0800 は不可)、または 020 で始まる 11 桁か 14 桁
 */
export function toSmsNumber(phone: string | null | undefined): string | null {
  if (!phone) return null;
  let n = phone.normalize("NFKC").replace(/[\s\-‐−ー()（）]/g, "");
  if (n.startsWith("+81")) n = `0${n.slice(3)}`;
  else if (n.startsWith("81") && n.length === 12) n = `0${n.slice(2)}`;
  if (!/^\d+$/.test(n)) return null;
  if (/^0[6789]0\d{8}$/.test(n)) return n.startsWith("0800") ? null : n;
  if (/^020(\d{8}|\d{11})$/.test(n)) return n;
  return null;
}

/** API が数える文字数(UTF-16 のコードユニット数。改行はすべて CRLF = 2 文字) */
export function smsLength(text: string): number {
  return text.replace(/\r\n|\r|\n/g, "\r\n").length;
}

/**
 * 通数の目安(料金の目安)。70 文字までは 1 通、超えたら 67 文字ごとに 1 通(ドコモは 66 文字ごと)。
 * 実際の通数は届いたあとに返る usage_count が正しい(ソフトバンクは 660 文字まで 1 通)
 */
export function estimateSegments(length: number): number {
  if (length <= 0) return 0;
  if (length <= 70) return 1;
  return Math.ceil(length / 66);
}

export const SMS_STATUS_LABELS: Record<SmsStatus, string> = {
  accepted: "送信中",
  delivered: "届きました",
  failed: "届きませんでした",
};

/** 配信エラーのコード → お客様対応に役立つ日本語 */
export const SMS_ERROR_LABELS: Record<string, string> = {
  SMSUnderMaintenance: "SMS 配信のメンテナンス中でした",
  CarrierIssue: "携帯会社側の問題で届きませんでした",
  DeviceUnreachable: "圏外か電源オフのため届きませんでした",
  NotReceivableSMSNumber: "SMS を受け取れない番号のようです",
  SameNumberLimitExceeded: "同じ番号への送信が続いたため届きませんでした",
  DeliveryTimeout: "時間内に届きませんでした",
  SystemFailure: "SMS サービス側のエラーで届きませんでした",
};

export function smsErrorLabel(code: string | null | undefined, fallback?: string | null): string | null {
  if (!code) return fallback ?? null;
  return SMS_ERROR_LABELS[code] ?? fallback ?? code;
}

/** 今月(JST)の 1 日 0 時を UTC の ISO 文字列に(月の送信数を数える範囲) */
export function monthStartIso(today: string): string {
  return new Date(`${today.slice(0, 7)}-01T00:00:00+09:00`).toISOString();
}
