// 連絡手段(電話・LINE・外部の予約サイト・メール・Instagram など)。DB には触らない純関数。
// 連絡手段は「サイトの設定」の 1 か所に持つ(LpSettings.contacts)。予約・問い合わせのセクション(contact)と、画面に固定するボタンは、
// ここから ID で選ぶ。お店の電話番号・予約ボタンの行き先(bookingUrl)・Instagram は、設定済みなら自動で選べる(ID は auto:...)。
// 押したときの行き先(href)は、このファイルが種類ごとに作る安全な形(tel: / mailto: / http(s))だけ。それ以外は作らない
import { LP_LIST_MAX, obj, safeUrl, str } from "./kit";
import { phoneCallPart, phoneCutByLength, phoneNumberPart } from "./phone";
import type { LpLinkData } from "./sources";

export const CONTACT_KINDS = ["tel", "line", "booking", "mail", "instagram", "url"] as const;
export type ContactKind = (typeof CONTACT_KINDS)[number];

/** 種類の名前(設定の選択肢)と、ボタンの文字の既定 */
export const CONTACT_KIND_LABELS: Record<ContactKind, string> = { tel: "電話", line: "LINE", booking: "ネット予約（外部の予約サイト）", mail: "メール", instagram: "Instagram", url: "そのほかのリンク" };
export const CONTACT_DEFAULT_LABELS: Record<ContactKind, string> = { tel: "電話", line: "LINE", booking: "ネット予約", mail: "メール", instagram: "Instagram", url: "詳しくはこちら" };

/** 入力の上限。label = 手段の名前(ボタンの文字)/ value = 電話番号・URL・メールアドレス・Instagram のアカウント名 */
export const CONTACT_LIMITS = { label: 12, value: 500 } as const;

/** サイトの設定に登録する連絡手段(自動で入るもの = auto:... は含まない) */
export type LpContactMethod = { id: string; kind: ContactKind; label: string; value: string };

/** 自動で入る連絡手段の ID */
export const CONTACT_AUTO_IDS = ["auto:booking", "auto:tel", "auto:instagram"] as const;
export type ContactAutoId = (typeof CONTACT_AUTO_IDS)[number];

/** 画面に出す・リンクにする形(決まったあと)。display = 番号・アドレス・アカウント名など、手段の名前のあとに添える文字 */
export type LpContactLink = { id: string; kind: ContactKind; label: string; href: string; external: boolean; display: string; auto: boolean };

const MAIL = /^[A-Za-z0-9._%+'-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}$/;
const TEL_CHARS = /^[\d+\-()\s]+$/;
const IG_NAME = /^[A-Za-z0-9._]{1,30}$/;
const httpOnly = (v: string): string => {
  const u = safeUrl(v);
  return /^https?:\/\//i.test(u) ? u : "";
};

/** 電話番号の全角の数字・ハイフン類・括弧・空白を、半角にする(０３−１２３４−５６７８ → 03-1234-5678)。そのほかの文字は変えない */
export function halfwidthTel(v: string): string {
  return v
    .normalize("NFKC")
    .replace(/[\u2010-\u2015\u2212\u30fc\uff70]/g, "-")
    .trim();
}

/** 電話番号の、電話をかける形(数字と先頭の + だけ)。かけられない形なら空 */
export function telDigits(v: string): string {
  const s = halfwidthTel(v);
  if (!TEL_CHARS.test(s)) return "";
  const d = s.replace(/[^\d+]/g, "");
  return /^\+?\d{6,15}$/.test(d) ? d : "";
}

/**
 * お店の電話番号(店舗情報の欄。補足つきでもよい)から、連絡手段 auto:tel に使う「番号の部分」を取り出す。リンク(tel:)・構造化データと同じ決まり(core/phone.ts)。
 * 補足が無い電話(今までも auto:tel になった = telDigits が使える入力)は、リンクも表示も入力のまま(今までと同じ)。ただし R2(決まった桁で終える)で番号を途切る入力(「03-1234-5678 090-1234-5678」)だけは、番号の部分にする。
 * 補足があるときは番号の部分だけ(例: 「03-1234-5678(受付 10 時〜)」→「03-1234-5678」)。読めなければ入力のまま(telDigits が使えないと決める)
 */
export function shopTelValue(phone: string): string {
  if (telDigits(phone) && !phoneCutByLength(phone)) return phone;
  const part = phoneNumberPart(phone);
  if (part) return part;
  if (telDigits(phone)) return phone;
  return phoneCallPart(phone) ?? phone;
}

/** 入力された値を、種類に合った保存の形にする。使えない値は null(例: tel は「03-1234-5678」、instagram は「@アカウント名」か プロフィールの URL) */
export function canonicalContactValue(kind: ContactKind, raw: string): string | null {
  // 長すぎる値は、切らずに使えない値にする(切ると、別の宛先になり得る)
  if (raw.length > CONTACT_LIMITS.value) return null;
  const s = raw.trim();
  if (!s) return null;
  switch (kind) {
    case "tel":
      return telDigits(s) ? halfwidthTel(s) : null;
    case "mail":
      return MAIL.test(s) ? s : null;
    case "instagram": {
      const m = /^https?:\/\/(?:www\.)?instagram\.com\/([A-Za-z0-9._]{1,30})\/?(?:[?#].*)?$/i.exec(s);
      const name = (m ? m[1] : s.replace(/^@/, "")).trim();
      return IG_NAME.test(name) ? name : null;
    }
    default:
      return httpOnly(s) || null;
  }
}

/** 設定画面の入力エラー(問題なければ null) */
export function contactValueError(kind: ContactKind, raw: string): string | null {
  // 種類の検査より先に長さを見る(切らずにエラーにする)
  if (raw.length > CONTACT_LIMITS.value) return `連絡先は ${CONTACT_LIMITS.value} 字までです（いまは ${raw.length} 字）`;
  if (!raw.trim()) return "連絡先を入力してください";
  if (canonicalContactValue(kind, raw)) return null;
  switch (kind) {
    case "tel":
      return "電話番号は、数字・「-」・「( )」・先頭の「+」で入力してください。全角でも構いません（例: 03-1234-5678）";
    case "mail":
      return "メールアドレスの形で入力してください（例: info@example.com）";
    case "instagram":
      return "Instagram は、アカウント名（例: @sample_shop）かプロフィールの URL を入力してください";
    default:
      return "http:// か https:// で始まる URL を入力してください";
  }
}

const isKind = (v: unknown): v is ContactKind => (CONTACT_KINDS as readonly unknown[]).includes(v);

/** 連絡手段の ID に使える文字(auto: と重ならないよう、: は使えない) */
const idOf = (v: unknown) => str(v, 24).replace(/[^A-Za-z0-9_-]/g, "");

/** サイトの設定の連絡手段を整える(使えない値の手段・ID の重なり・上限を超えた分は捨てる) */
export function normalizeContacts(v: unknown): LpContactMethod[] {
  const seen = new Set<string>();
  const out: LpContactMethod[] = [];
  for (const x of (Array.isArray(v) ? v : []).slice(0, LP_LIST_MAX.contactSettings)) {
    const o = obj(x);
    const id = idOf(o.id);
    if (!id || seen.has(id) || !isKind(o.kind)) continue;
    const value = canonicalContactValue(o.kind, typeof o.value === "string" ? o.value : "");
    if (!value) continue;
    seen.add(id);
    out.push({ id, kind: o.kind, label: str(o.label, CONTACT_LIMITS.label).trim(), value });
  }
  return out;
}

/** 種類と値から、押したときの行き先と、添える文字を決める(値は canonicalContactValue を通ったもの) */
function linkOf(kind: ContactKind, value: string): { href: string; external: boolean; display: string } | null {
  switch (kind) {
    case "tel": {
      const d = telDigits(value);
      return d ? { href: `tel:${d}`, external: false, display: value.trim() } : null;
    }
    case "mail":
      return MAIL.test(value) ? { href: `mailto:${value}`, external: false, display: value } : null;
    case "instagram":
      return IG_NAME.test(value) ? { href: `https://www.instagram.com/${value}/`, external: true, display: `@${value}` } : null;
    default: {
      const href = httpOnly(value);
      if (!href) return null;
      let host = href;
      try {
        host = new URL(href).host;
      } catch {
        /* そのまま */
      }
      return { href, external: true, display: host };
    }
  }
}

/**
 * いま使える連絡手段(自動で入るもの → サイトの設定の順)。出せないもの(電話番号が未設定など)は入らない。
 * auto:booking = サイトの設定の「予約ボタンの行き先」/ auto:tel = お店の電話番号 / auto:instagram = お店の Instagram
 */
export function resolveContacts(data: Pick<LpLinkData, "shop" | "booking" | "instagram" | "contacts">): LpContactLink[] {
  const out: LpContactLink[] = [];
  const booking = data.booking.enabled ? httpOnly(data.booking.url) : "";
  if (booking) out.push({ id: "auto:booking", kind: "booking", label: CONTACT_DEFAULT_LABELS.booking, href: booking, external: true, display: "", auto: true });
  const tel = linkOf("tel", shopTelValue(data.shop.phone));
  if (tel) out.push({ id: "auto:tel", kind: "tel", label: CONTACT_DEFAULT_LABELS.tel, ...tel, auto: true });
  const ig = data.instagram?.username ? linkOf("instagram", data.instagram.username) : null;
  if (ig) out.push({ id: "auto:instagram", kind: "instagram", label: CONTACT_DEFAULT_LABELS.instagram, ...ig, auto: true });
  for (const c of data.contacts ?? []) {
    const l = linkOf(c.kind, c.value);
    if (l) out.push({ id: c.id, kind: c.kind, label: c.label.trim() || CONTACT_DEFAULT_LABELS[c.kind], ...l, auto: false });
  }
  return out;
}

/** 選ぶ画面に出す一覧: 自動で入るもの(未設定のものも、その旨つきで)と、サイトの設定の手段。ok = いま使える */
export function contactChoices(data: Pick<LpLinkData, "shop" | "booking" | "instagram" | "contacts">): { id: string; label: string; ok: boolean }[] {
  const links = resolveContacts(data);
  const byId = new Map(links.map((l) => [l.id, l]));
  const name = (id: string, base: string, off: string) => {
    const l = byId.get(id);
    return { id, label: l ? `${base}（${l.display || "設定済み"}）` : `${base}（${off}）`, ok: Boolean(l) };
  };
  return [
    name("auto:booking", "ネット予約", "未設定: サイトの設定の「予約ボタンの行き先」"),
    name("auto:tel", "電話", "未設定: 店舗情報の電話番号"),
    name("auto:instagram", "Instagram", "未接続"),
    ...(data.contacts ?? []).map((c) => {
      const l = byId.get(c.id);
      return { id: c.id, label: `${c.label.trim() || CONTACT_DEFAULT_LABELS[c.kind]}（${l?.display ?? c.value}）`, ok: Boolean(l) };
    }),
  ];
}

// ---- 画面に固定する予約・連絡ボタン ----

/** bottom = スマホは画面の下端の帯(PC は出さない)/ side = スマホは下の帯、PC は右端の縦のタブ(1 つ)/ none = 出さない */
export const LP_FIXED_CTA_MODES = {
  bottom: { label: "下の帯", hint: "スマホで、画面の下端に帯を出します。パソコンでは出しません（ヘッダーの予約ボタンがあります）" },
  side: { label: "右端のタブ", hint: "パソコンでは右端に縦のタブを 1 つ、スマホでは下の帯を出します" },
  none: { label: "出さない", hint: "固定のボタンは出しません" },
} as const;
export type LpFixedCtaMode = keyof typeof LP_FIXED_CTA_MODES;
export const LP_FIXED_CTA_MODE_IDS = Object.keys(LP_FIXED_CTA_MODES) as LpFixedCtaMode[];
/** 固定のボタンに並べられる手段の数 */
export const LP_FIXED_CTA_MAX = 3;

/** items = 出す手段の ID(空 = 自動: ネット予約・電話・LINE などから、使えるものを最大 3 つ) */
export type LpFixedCta = { mode: LpFixedCtaMode; items: string[] };
export const DEFAULT_LP_FIXED_CTA: LpFixedCta = { mode: "bottom", items: [] };
/** 保存済みのページ(この設定ができる前に作ったもの)は、見た目を変えないよう「出さない」 */
export const LEGACY_LP_FIXED_CTA: LpFixedCta = { mode: "none", items: [] };

export function normalizeFixedCta(v: unknown): LpFixedCta {
  if (v === undefined) return { ...LEGACY_LP_FIXED_CTA };
  const o = obj(v);
  const seen = new Set<string>();
  const items = (Array.isArray(o.items) ? o.items : [])
    .map((x) => (typeof x === "string" ? x.slice(0, 40) : ""))
    .filter((x) => x && !seen.has(x) && seen.add(x))
    .slice(0, LP_FIXED_CTA_MAX);
  return { mode: (LP_FIXED_CTA_MODE_IDS as string[]).includes(o.mode as string) ? (o.mode as LpFixedCtaMode) : "none", items };
}

/** 自動で選ぶときの優先順(重要なものから) */
const AUTO_PRIORITY: ContactKind[] = ["booking", "tel", "line", "instagram", "mail", "url"];

/**
 * 固定のボタンに出す手段。左から重要度の低い順で、主なボタンがいちばん右(最後)。
 * 並べた手段(items)があれば、その順(使えない手段は飛ばす)。無ければ、使える手段から優先順に最大 3 つ
 */
export function fixedCtaLinks(f: LpFixedCta, data: Pick<LpLinkData, "shop" | "booking" | "instagram" | "contacts">): LpContactLink[] {
  if (f.mode === "none") return [];
  const all = resolveContacts(data);
  if (f.items.length) return f.items.map((id) => all.find((l) => l.id === id)).filter((l): l is LpContactLink => Boolean(l));
  const rank = (l: LpContactLink) => AUTO_PRIORITY.indexOf(l.kind);
  // 同じ種類は 1 つだけ(自動で入るもの → 設定の順で、先のものを残す。外部の予約サイトを 2 つ登録しても「ネット予約」が 2 つ並ばない)
  const kinds = new Set<ContactKind>();
  return [...all]
    .sort((a, b) => rank(a) - rank(b))
    .filter((l) => !kinds.has(l.kind) && kinds.add(l.kind))
    .slice(0, LP_FIXED_CTA_MAX)
    .reverse();
}
