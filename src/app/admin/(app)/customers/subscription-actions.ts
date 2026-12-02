"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db/client";
import { customerSubscriptions, menus } from "@/db/schema";
import { auditActor, requireAuth } from "@/lib/auth";
import { logAudit } from "@/lib/data/audit";
import { isValidDate, jstDate } from "@/lib/domain/time";

export type SubscriptionFormState = { error?: string; ok?: string } | null;

function revalidate(customerId: number) {
  revalidatePath(`/admin/customers/${customerId}`);
  revalidatePath("/book", "layout");
}

/** サブスクの開始(来店時に Airペイ で自動引き落としを設定したら記録する) */
export async function startSubscription(customerId: number, _: SubscriptionFormState, fd: FormData): Promise<SubscriptionFormState> {
  await requireAuth();
  const menuId = Number(fd.get("menuId"));
  const startDate = String(fd.get("startDate") ?? "");
  if (!Number.isInteger(menuId) || menuId <= 0) return { error: "プランを選んでください" };
  if (!isValidDate(startDate)) return { error: "開始日を正しく入力してください" };
  const menu = await db.query.menus.findFirst({ where: and(eq(menus.id, menuId), eq(menus.isSubscription, true)) });
  if (!menu) return { error: "サブスクのメニューが見つかりません" };
  const existing = await db.query.customerSubscriptions.findFirst({
    where: and(eq(customerSubscriptions.customerId, customerId), eq(customerSubscriptions.menuId, menuId), eq(customerSubscriptions.status, "active")),
  });
  if (existing) return { error: "このプランはすでに加入中です" };
  const [row] = await db.insert(customerSubscriptions).values({ customerId, menuId, startDate, status: "active" }).returning({ id: customerSubscriptions.id });
  await logAudit({ actor: await auditActor(), action: "subscription.start", targetType: "customer", targetId: customerId, details: { subscriptionId: row.id, menuId, menu: menu.name, startDate } });
  revalidate(customerId);
  return { ok: "サブスクを開始しました" };
}

const ACTIONS = {
  suspend: { status: "suspended", label: "subscription.suspend" },
  resume: { status: "active", label: "subscription.resume" },
  cancel: { status: "cancelled", label: "subscription.cancel" },
} as const;

/** スタッフによる停止(引き落としが確認できない) / 再開 / 解約 */
export async function changeSubscription(id: number, action: keyof typeof ACTIONS) {
  await requireAuth();
  const s = await db.query.customerSubscriptions.findFirst({ where: eq(customerSubscriptions.id, id) });
  if (!s || !(action in ACTIONS)) return;
  const today = jstDate();
  const a = ACTIONS[action];
  await db
    .update(customerSubscriptions)
    .set(
      action === "suspend"
        ? { status: "suspended", suspendedOn: today }
        : action === "resume"
          ? { status: "active", suspendedOn: null, cancelledOn: null, cancelledBy: null }
          : { status: "cancelled", cancelledOn: today, cancelledBy: "staff" },
    )
    .where(eq(customerSubscriptions.id, id));
  await logAudit({ actor: await auditActor(), action: a.label, targetType: "customer", targetId: s.customerId, details: { subscriptionId: id, from: s.status, to: a.status } });
  revalidate(s.customerId);
}
