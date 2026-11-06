"use server";

import { asc, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db/client";
import { menuMaterials, menus } from "@/db/schema";
import { requireAuth } from "@/lib/auth";
import { normalizeSteps, type ServiceStep, stepsDuration } from "@/lib/domain/steps";
import { isInvoiceNumber } from "@/lib/domain/receipt";
import { hmToMin } from "@/lib/domain/time";
import { getSettings, saveSettings, type ShopSettings } from "@/lib/settings";
import { MENU_CATEGORIES, normalizeCategoryColors, normalizeColor } from "@/lib/labels";

export type SettingsState = { error?: string; ok?: boolean } | null;

export async function saveShopSettings(_: SettingsState, fd: FormData): Promise<SettingsState> {
  await requireAuth();
  const openMin = hmToMin(String(fd.get("open") ?? ""));
  const closeMin = hmToMin(String(fd.get("close") ?? ""));
  if (openMin == null || closeMin == null || openMin >= closeMin) return { error: "営業時間を正しく入力してください" };

  const num = z.coerce.number().int();
  const step = num.min(5).max(60).safeParse(fd.get("slotStepMin"));
  const cycle = num.min(7).max(365).safeParse(fd.get("defaultCycleDays"));
  if (!step.success) return { error: "予約の刻みは5〜60分で入力してください" };
  if (!cycle.success) return { error: "再来店の目安は7〜365日で入力してください" };
  const parallel = num.min(1).max(5).safeParse(fd.get("maxParallel"));
  if (!parallel.success) return { error: "同時施術の上限は1〜5名で入力してください" };

  const text = (k: string) => String(fd.get(k) ?? "").trim();
  const current = await getSettings();
  // 登録番号は全角や空白・ハイフン混じりでも受け付けて T+13 桁にそろえる
  const invoiceNumber = text("invoiceNumber").normalize("NFKC").toUpperCase().replace(/[\s-]/g, "");
  if (invoiceNumber && !isInvoiceNumber(invoiceNumber)) return { error: "登録番号は T から始まる 14 文字（T＋13 桁の数字）で入力してください" };
  const value: ShopSettings = {
    shopName: text("shopName") || "Rota Hair",
    shopPhone: text("shopPhone"),
    shopAddress: text("shopAddress").slice(0, 120),
    invoiceNumber,
    receiptFooter: text("receiptFooter").slice(0, 200),
    openMin,
    closeMin,
    closedWeekdays: fd.getAll("closedWeekdays").map(Number).filter((n) => n >= 0 && n <= 6),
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
  revalidatePath("/", "layout");
  return { ok: true };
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
});

export async function saveMenu(id: number | null, _: SettingsState, fd: FormData): Promise<SettingsState> {
  await requireAuth();
  const parsed = MenuInput.safeParse(Object.fromEntries(fd.entries()));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { steps: rawSteps, ...d } = parsed.data;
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
  const values = { ...d, durationMin: steps ? stepsDuration(steps) : d.durationMin, steps, processStartMin: null, processMin: null };
  if (id) await db.update(menus).set(values).where(eq(menus.id, id));
  else await db.insert(menus).values(values);
  revalidatePath("/settings/menus");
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
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function toggleMenu(id: number, active: boolean) {
  await requireAuth();
  await db.update(menus).set({ active }).where(eq(menus.id, id));
  revalidatePath("/settings/menus");
}

/** メニュー1回あたりの使用材料を丸ごと置き換える(原価計算用) */
export async function saveMenuMaterials(menuId: number, lines: { itemId: number; amount: number }[]): Promise<SettingsState> {
  await requireAuth();
  const valid = new Map<number, number>();
  for (const l of lines) {
    if (!Number.isInteger(l.itemId) || !Number.isFinite(l.amount) || l.amount <= 0) continue;
    valid.set(l.itemId, (valid.get(l.itemId) ?? 0) + l.amount);
  }
  await db.transaction(async (tx) => {
    await tx.delete(menuMaterials).where(eq(menuMaterials.menuId, menuId));
    if (valid.size)
      await tx.insert(menuMaterials).values([...valid].map(([itemId, amount]) => ({ menuId, itemId, amount })));
  });
  revalidatePath("/settings/menus");
  return { ok: true };
}
