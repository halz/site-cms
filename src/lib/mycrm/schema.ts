// MyCRM から受け取る「サイト連携」の JSON の形(version 1)。純関数だけ(DB・通信には触らない)。
// 形・文字数・件数が合わないものは、まるごと失敗にする(前の内容を使い続ける)。知らない項目は捨てる
import { z } from "zod";

export const MYCRM_LIMITS = {
  name: 200,
  description: 2000,
  category: 64,
  role: 100,
  menuText: 1000,
  menus: 500,
  staff: 200,
  promotions: 200,
  price: 100_000_000,
} as const;

const text = (max: number) => z.string().max(max);
/** 店舗情報の文字は、長すぎても全部は捨てず、上限で切って取り込む(ほかの項目を生かす) */
const clip = (max: number) => z.string().transform((v) => [...v].slice(0, max).join(""));
const money = z.number().int().min(0).max(MYCRM_LIMITS.price);
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const id = z.number().int().min(1);

const menu = z.object({
  id,
  name: text(MYCRM_LIMITS.name).min(1),
  category: text(MYCRM_LIMITS.category),
  price: money,
  durationMin: z.number().int().min(0).max(24 * 60),
  description: text(MYCRM_LIMITS.description).nullable().optional(),
});
const staff = z.object({
  id,
  name: text(MYCRM_LIMITS.name).min(1),
  role: text(MYCRM_LIMITS.role).nullable().optional(),
});
const promotion = z.object({
  id,
  name: text(MYCRM_LIMITS.name).min(1),
  setPrice: money,
  regularPrice: money,
  menuText: text(MYCRM_LIMITS.menuText),
  startDate: date.nullable().optional(),
  endDate: date.nullable().optional(),
});

/** 店舗情報(MyCRM の設定)。形が合わないときは(長い文字は上限で切る)、これだけ捨てて、ほかの内容は取り込む(.catch)。営業時間と定休日は 1 組として扱う */
const shopSchema = z
  .object({
    name: clip(MYCRM_LIMITS.name),
    phone: clip(40),
    address: clip(300),
    openMin: z.number().int().min(0).max(24 * 60),
    closeMin: z.number().int().min(0).max(24 * 60),
    closedWeekdays: z.array(z.number().int().min(0).max(6)).max(7),
  })
  .refine((s) => s.openMin < s.closeMin, "営業時間が正しくありません");
export type MycrmShop = z.infer<typeof shopSchema>;

function uniqueIds(rows: { id: number }[]): boolean {
  return new Set(rows.map((r) => r.id)).size === rows.length;
}

/** MyCRM の応答(version 1)。zod の既定で、知らない項目は捨てられる */
export const siteDataSchema = z.object({
  version: z.literal(1),
  generatedAt: z.string().max(64).optional(),
  shop: shopSchema.nullish().catch(undefined),
  menus: z.array(menu).max(MYCRM_LIMITS.menus).refine(uniqueIds, "id が重複しています"),
  staff: z.array(staff).max(MYCRM_LIMITS.staff).refine(uniqueIds, "id が重複しています"),
  promotions: z.array(promotion).max(MYCRM_LIMITS.promotions).refine(uniqueIds, "id が重複しています"),
  booking: z.object({ enabled: z.boolean(), url: z.string().max(2048).nullable().optional() }),
});

/** 保存する中身(取り込んだ内容。MyCMS の LP がそのまま使える形) */
export type MycrmSnapshot = {
  /** 店舗情報。古い取り込み・古い MyCRM・形が合わないときは無い(= MyCMS 自身の値を使う) */
  shop?: MycrmShop;
  menus: { id: number; name: string; category: string; price: number; durationMin: number; description: string | null }[];
  staff: { id: number; name: string; role: string | null }[];
  promotions: { id: number; name: string; setPrice: number; regularPrice: number; menuText: string; startDate: string | null; endDate: string | null }[];
  /** Web 予約の行き先(保存した URL と同じ origin の http(s) だけ。それ以外は null = 「Web 予約なし」) */
  booking: { enabled: boolean; url: string } | null;
};

/** 予約の行き先は、保存した URL(origin)と同じ origin の http(s) のときだけ使う */
export function safeBookingUrl(raw: string | null | undefined, origin: string): string | null {
  if (!raw) return null;
  try {
    const u = new URL(raw);
    if (u.protocol !== "https:" && u.protocol !== "http:") return null;
    if (u.username || u.password) return null;
    if (u.origin !== origin) return null;
    return u.toString();
  } catch {
    return null;
  }
}

export type ParseResult = { ok: true; snapshot: MycrmSnapshot } | { ok: false };

/** 受け取った JSON を検査して、保存する形にする。合わなければ ok:false(理由の詳細は返さない = ログに内容を出さない) */
export function parseSiteData(raw: unknown, origin: string): ParseResult {
  const r = siteDataSchema.safeParse(raw);
  if (!r.success) return { ok: false };
  const d = r.data;
  const url = d.booking.enabled ? safeBookingUrl(d.booking.url, origin) : null;
  return {
    ok: true,
    snapshot: {
      ...(d.shop ? { shop: { ...d.shop, name: d.shop.name.trim(), phone: d.shop.phone.trim(), address: d.shop.address.trim(), closedWeekdays: [...new Set(d.shop.closedWeekdays)].sort((a, b) => a - b) } } : {}),
      menus: d.menus.map((m) => ({ id: m.id, name: m.name, category: m.category, price: m.price, durationMin: m.durationMin, description: m.description ? m.description : null })),
      staff: d.staff.map((s) => ({ id: s.id, name: s.name, role: s.role ? s.role : null })),
      promotions: d.promotions.map((p) => ({ id: p.id, name: p.name, setPrice: p.setPrice, regularPrice: p.regularPrice, menuText: p.menuText, startDate: p.startDate ?? null, endDate: p.endDate ?? null })),
      booking: url ? { enabled: true, url } : null,
    },
  };
}

/** DB から読み戻したときの検査(壊れていたら使わない = 空の扱い) */
export const storedSnapshotSchema = z.object({
  shop: shopSchema.optional().catch(undefined),
  menus: z.array(z.object({ id: z.number(), name: z.string(), category: z.string(), price: z.number(), durationMin: z.number(), description: z.string().nullable() })),
  staff: z.array(z.object({ id: z.number(), name: z.string(), role: z.string().nullable() })),
  promotions: z.array(
    z.object({ id: z.number(), name: z.string(), setPrice: z.number(), regularPrice: z.number(), menuText: z.string(), startDate: z.string().nullable(), endDate: z.string().nullable() }),
  ),
  booking: z.object({ enabled: z.literal(true), url: z.string() }).nullable(),
});
