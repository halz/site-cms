"use server";

import { asc, desc, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db/client";
import { menuMaterials, menus } from "@/db/schema";
import { requireAuth } from "@/lib/auth";
import { audit } from "@/lib/data/audit";
import { diffFields, pickKeys } from "@/lib/domain/audit";
import { normalizeSteps, type ServiceStep, stepsDuration } from "@/lib/domain/steps";
import { isInvoiceNumber } from "@/lib/domain/receipt";
import { hmToMin } from "@/lib/domain/time";
import { getFaviconVersion, getSettings, saveFavicon, saveSettings, type ShopSettings } from "@/lib/settings";
import { getShopInfo } from "@/lib/shop-info";
import { MENU_CATEGORIES, normalizeCategoryColors, normalizeColor } from "@/lib/labels";
import { invalidateLpInAction } from "@/lp/public";

export type SettingsState = { error?: string; ok?: boolean } | null;

export async function saveShopSettings(_: SettingsState, fd: FormData): Promise<SettingsState> {
  await requireAuth();
  // MyCRM から使っている項目は、画面の値を受け取らず、保存してある自分の値のまま残す(MyCRM の値を書き込まない・自分の値を消さない)
  const { raw: current, from } = await getShopInfo();
  const openMin = from.hours ? current.openMin : hmToMin(String(fd.get("open") ?? ""));
  const closeMin = from.hours ? current.closeMin : hmToMin(String(fd.get("close") ?? ""));
  if (openMin == null || closeMin == null || openMin >= closeMin) return { error: "営業時間を正しく入力してください" };

  const num = z.coerce.number().int();
  const step = num.min(5).max(60).safeParse(fd.get("slotStepMin"));
  const cycle = num.min(7).max(365).safeParse(fd.get("defaultCycleDays"));
  if (!step.success) return { error: "予約の刻みは5〜60分で入力してください" };
  if (!cycle.success) return { error: "再来店の目安は7〜365日で入力してください" };
  const parallel = num.min(1).max(5).safeParse(fd.get("maxParallel"));
  if (!parallel.success) return { error: "同時施術の上限は1〜5名で入力してください" };

  const text = (k: string) => String(fd.get(k) ?? "").trim();
  // 登録番号は全角や空白・ハイフン混じりでも受け付けて T+13 桁にそろえる
  const invoiceNumber = text("invoiceNumber").normalize("NFKC").toUpperCase().replace(/[\s-]/g, "");
  if (invoiceNumber && !isInvoiceNumber(invoiceNumber)) return { error: "登録番号は T から始まる 14 文字（T＋13 桁の数字）で入力してください" };
  const value: ShopSettings = {
    shopName: from.name ? current.shopName : text("shopName"),
    shopPhone: from.phone ? current.shopPhone : text("shopPhone"),
    shopAddress: from.address ? current.shopAddress : text("shopAddress").slice(0, 120),
    invoiceNumber,
    receiptFooter: text("receiptFooter").slice(0, 200),
    openMin,
    closeMin,
    closedWeekdays: from.hours ? current.closedWeekdays : fd.getAll("closedWeekdays").map(Number).filter((n) => n >= 0 && n <= 6),
    slotStepMin: step.data,
    maxParallel: parallel.data,
    defaultCycleDays: cycle.data,
    categoryColors: current.categoryColors, // メニュー設定で別に保存
    templates: {
      reminder: text("tpl_reminder"),
      thanks: text("tpl_thanks"),
      revisit: text("tpl_revisit"),
      birthday: text("tpl_birthday"),
      bookingConfirmed: text("tpl_bookingConfirmed"),
      bookingDeclined: text("tpl_bookingDeclined"),
      bookingProposed: text("tpl_bookingProposed"),
      bookingRequested: text("tpl_bookingRequested"),
    },
  };
  if (Object.values(value.templates).some((t) => !t)) return { error: "文面テンプレートを空にはできません" };
  await saveSettings(value);
  const { templates: tBefore, ...restBefore } = current;
  const { templates: tAfter, ...restAfter } = value;
  await audit("settings.shop", { targetType: "settings", details: { changes: { ...diffFields(restBefore, restAfter, { ignore: ["categoryColors"] }), ...prefixKeys("文面.", diffFields(tBefore, tAfter)) } } });
  invalidateLpInAction(); // 公開 LP に出る内容なので、すぐ反映する
  revalidatePath("/", "layout");
  return { ok: true };
}

const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const FAVICON_MAX_BYTES = 200 * 1024;

/** サイトのアイコン(ファビコン)を保存する。画像はブラウザで 192×192 の PNG にしてから送られてくる */
export async function saveFaviconImage(_: SettingsState, fd: FormData): Promise<SettingsState> {
  await requireAuth();
  const file = fd.get("icon");
  if (!(file instanceof File) || file.size === 0) return { error: "画像を選んでください" };
  if (file.size > FAVICON_MAX_BYTES) return { error: "画像が大きすぎます（200KB まで）" };
  const buf = Buffer.from(await file.arrayBuffer());
  if (!PNG_MAGIC.every((b, i) => buf[i] === b)) return { error: "PNG 画像として読み取れませんでした。別の画像を選んでください" };
  const had = Boolean(await getFaviconVersion());
  await saveFavicon({ data: buf.toString("base64"), updatedAt: new Date().toISOString() });
  await audit("settings.favicon", { targetType: "settings", details: { change: had ? "変更" : "設定", bytes: buf.length } });
  revalidatePath("/", "layout");
  return { ok: true };
}

/** アイコンを既定(R のアイコン)に戻す */
export async function resetFaviconImage(): Promise<void> {
  await requireAuth();
  if (!(await getFaviconVersion())) return;
  await saveFavicon(null);
  await audit("settings.favicon", { targetType: "settings", details: { change: "既定に戻す" } });
  revalidatePath("/", "layout");
}

function prefixKeys<T>(prefix: string, o: Record<string, T>): Record<string, T> {
  return Object.fromEntries(Object.entries(o).map(([k, v]) => [prefix + k, v]));
}

/** メニュー設定: カテゴリごとの色(タイムラインの予約ブロックの色) */
export async function saveCategoryColors(_: SettingsState, fd: FormData): Promise<SettingsState> {
  await requireAuth();
  const current = await getSettings();
  const colors = { ...current.categoryColors };
  for (const c of MENU_CATEGORIES) {
    const hex = normalizeColor(fd.get(`color_${c}`));
    if (!hex) return { error: "色を選んでください" };
    colors[c] = hex;
  }
  await saveSettings({ ...current, categoryColors: normalizeCategoryColors(colors) });
  await audit("settings.colors", { targetType: "settings", details: { changes: diffFields(current.categoryColors, normalizeCategoryColors(colors)) } });
  revalidatePath("/", "layout");
  return { ok: true };
}

const MenuInput = z.object({
  name: z.string().trim().min(1, "メニュー名を入力してください"),
  category: z.enum(["cut", "color", "perm", "treatment", "other"]),
  price: z.coerce.number().int().min(0, "料金を入力してください"),
  durationMin: z.coerce.number().int().min(5, "所要時間は5分以上にしてください"),
  cycleDays: z.preprocess((v) => (v === "" || v == null ? null : v), z.coerce.number().int().min(1).nullable()),
  steps: z.string().optional(),
  bookable: z.preprocess((v) => v === "on", z.boolean()),
  description: z.preprocess((v) => (typeof v === "string" && v.trim() ? v.trim() : null), z.string().max(300).nullable()),
  sortOrder: z.coerce.number().int().default(0),
  discountExempt: z.preprocess((v) => v === "on", z.boolean()),
  subscribeUrl: z.preprocess((v) => (typeof v === "string" && v.trim() ? v.trim() : null), z.string().max(500).nullable()).optional(),
  cancelUrl: z.preprocess((v) => (typeof v === "string" && v.trim() ? v.trim() : null), z.string().max(500).nullable()).optional(),
});

const isHttpUrl = (s: string | null | undefined) => {
  if (!s) return false;
  try {
    const u = new URL(s);
    return u.protocol === "https:" || u.protocol === "http:";
  } catch {
    return false;
  }
};

export async function saveMenu(id: number | null, _: SettingsState, fd: FormData): Promise<SettingsState> {
  await requireAuth();
  const parsed = MenuInput.safeParse(Object.fromEntries(fd.entries()));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { steps: rawSteps, subscribeUrl, cancelUrl, ...d } = parsed.data;
  // サブスクメニューは登録用・解除用の URL が必須(サブスクかどうかは保存済みの値で決める)
  const current = id ? await db.query.menus.findFirst({ where: eq(menus.id, id) }) : null;
  const isSubscription = Boolean(current?.isSubscription);
  if (isSubscription) {
    if (!isHttpUrl(subscribeUrl)) return { error: "サブスクの登録用 URL を入力してください（https:// から始まる URL）" };
    if (!isHttpUrl(cancelUrl)) return { error: "サブスクの解除用 URL を入力してください（https:// から始まる URL）" };
  }
  // 工程: 名前の無い行は弾き、所要時間は工程の合計にそろえる。旧形式の放置時間は使わない(null に戻す)
  let steps: ServiceStep[] | null = null;
  if (rawSteps) {
    let raw: unknown;
    try {
      raw = JSON.parse(rawSteps);
    } catch {
      return { error: "工程の形式が正しくありません" };
    }
    if (Array.isArray(raw) && raw.some((r) => !(typeof r?.name === "string" && r.name.trim()))) return { error: "工程の名前を入力してください" };
    steps = normalizeSteps(raw);
    if (!steps.length) return { error: "工程を 1 つ以上入れてください" };
    if (stepsDuration(steps) < 5) return { error: "所要時間は5分以上にしてください" };
  }
  const values = {
    ...d,
    durationMin: steps ? stepsDuration(steps) : d.durationMin,
    steps,
    processStartMin: null,
    processMin: null,
    ...(isSubscription
      ? {
          subscribeUrl,
          cancelUrl,
          // サブスク版を作った直後(URL 未設定で停止中)は、URL を入れて保存した時点で使えるようにする
          ...(current && !current.subscribeUrl ? { active: true } : {}),
        }
      : {}),
  };
  if (id) {
    await db.update(menus).set(values).where(eq(menus.id, id));
    await audit("menu.update", { targetType: "menu", targetId: id, details: { name: values.name, changes: diffFields(pickKeys(current, Object.keys(values)), values) } });
  } else {
    const [row] = await db.insert(menus).values(values).returning({ id: menus.id });
    await audit("menu.create", { targetType: "menu", targetId: row.id, details: { name: values.name, price: values.price, durationMin: values.durationMin } });
  }
  invalidateLpInAction(); // 公開 LP に出る内容なので、すぐ反映する
  revalidatePath("/admin/settings/menus");
  return { ok: true };
}

/**
 * メニューの表示順を保存する(一覧のドラッグ・↑↓)。ids は全メニューの新しい並び。
 * 知らない id は無視し、ids に無いメニューは後ろに今の順で付ける(画面が古くても順序が壊れないように)
 */
export async function reorderMenus(ids: number[]): Promise<SettingsState> {
  await requireAuth();
  if (!Array.isArray(ids) || !ids.every((x) => Number.isInteger(x))) return { error: "形式が正しくありません" };
  const list = await db.select({ id: menus.id }).from(menus).orderBy(asc(menus.sortOrder), asc(menus.id));
  const known = new Set(list.map((m) => m.id));
  const seen = new Set<number>();
  const order = ids.filter((id) => known.has(id) && !seen.has(id) && seen.add(id));
  for (const m of list) if (!seen.has(m.id)) order.push(m.id);
  await db.transaction(async (tx) => {
    for (const [k, id] of order.entries()) await tx.update(menus).set({ sortOrder: k }).where(eq(menus.id, id));
  });
  await audit("menu.reorder", { targetType: "menu", details: { order } });
  invalidateLpInAction(); // 公開 LP に出る内容なので、すぐ反映する
  revalidatePath("/", "layout");
  return { ok: true };
}

/**
 * 既存のメニューからサブスク版を作る(別のメニューとして複製)。材料もコピーする。
 * 登録用・解除用の URL を入れて保存するまでは停止中にしておく
 */
export async function createSubscriptionMenu(menuId: number): Promise<{ id: number } | { error: string }> {
  await requireAuth();
  const m = await db.query.menus.findFirst({ where: eq(menus.id, menuId) });
  if (!m) return { error: "メニューが見つかりません" };
  if (m.isSubscription) return { error: "このメニューはすでにサブスクです" };
  const mats = await db.select().from(menuMaterials).where(eq(menuMaterials.menuId, menuId));
  const last = await db.select({ sortOrder: menus.sortOrder }).from(menus).orderBy(desc(menus.sortOrder)).limit(1);
  const created = await db.transaction(async (tx) => {
    const { id: _id, ...rest } = m;
    void _id;
    const [row] = await tx
      .insert(menus)
      .values({ ...rest, name: `${m.name}（サブスク）`, isSubscription: true, subscribeUrl: null, cancelUrl: null, active: false, sortOrder: (last[0]?.sortOrder ?? 0) + 1 })
      .returning({ id: menus.id });
    if (mats.length) await tx.insert(menuMaterials).values(mats.map((x) => ({ menuId: row.id, itemId: x.itemId, amount: x.amount })));
    return row;
  });
  await audit("menu.subscription_create", { targetType: "menu", targetId: created.id, details: { from: { id: m.id, name: m.name }, materials: mats.length } });
  revalidatePath("/admin/settings/menus");
  return { id: created.id };
}

export async function toggleMenu(id: number, active: boolean) {
  await requireAuth();
  await db.update(menus).set({ active }).where(eq(menus.id, id));
  await audit("menu.active", { targetType: "menu", targetId: id, details: { active } });
  invalidateLpInAction(); // 公開 LP に出る内容なので、すぐ反映する
  revalidatePath("/admin/settings/menus");
}

/** メニュー1回あたりの使用材料を丸ごと置き換える(原価計算用) */
export async function saveMenuMaterials(menuId: number, lines: { itemId: number; amount: number }[]): Promise<SettingsState> {
  await requireAuth();
  const valid = new Map<number, number>();
  for (const l of lines) {
    if (!Number.isInteger(l.itemId) || !Number.isFinite(l.amount) || l.amount <= 0) continue;
    valid.set(l.itemId, (valid.get(l.itemId) ?? 0) + l.amount);
  }
  const before = await db.select({ itemId: menuMaterials.itemId, amount: menuMaterials.amount }).from(menuMaterials).where(eq(menuMaterials.menuId, menuId));
  await db.transaction(async (tx) => {
    await tx.delete(menuMaterials).where(eq(menuMaterials.menuId, menuId));
    if (valid.size)
      await tx.insert(menuMaterials).values([...valid].map(([itemId, amount]) => ({ menuId, itemId, amount })));
  });
  await audit("menu.materials", { targetType: "menu", targetId: menuId, details: { before, after: [...valid].map(([itemId, amount]) => ({ itemId, amount })) } });
  revalidatePath("/admin/settings/menus");
  return { ok: true };
}
