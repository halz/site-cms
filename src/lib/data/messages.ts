import "server-only";
import { and, asc, desc, eq, gte, inArray, lt, lte, notInArray, or, sql } from "drizzle-orm";
import { db } from "@/db/client";
import { customers, menus, messageTasks, reservationMenus, reservations } from "@/db/schema";
import { findRevisitCandidates, isBirthdayMonth, type VisitInfo } from "@/lib/domain/followup";
import { renderTemplate } from "@/lib/domain/template";
import { addDays, formatDateJa, minToHm } from "@/lib/domain/time";
import { getSettings } from "@/lib/settings";
import { currentReviewUrl } from "@/lib/social/review-url";
import { menuLabel, visitLabel } from "./reservations";

type NewTask = typeof messageTasks.$inferInsert;

/**
 * 送信すべき案内(リマインド・お礼・再来店・誕生月)を洗い出して送信キューに積む。
 * dedupeKey により何度実行しても同じ案内は1件だけ(cron・画面表示のどちらから呼んでも安全)。
 */
export async function generateMessageTasks(today: string): Promise<number> {
  const s = await getSettings();
  // {reviewUrl}: Google の口コミを書くページ(Instagram・Google 連携。設定が無ければ空)
  const base = { shop: s.shopName, shopPhone: s.shopPhone, reviewUrl: await currentReviewUrl() };
  const tasks: NewTask[] = [];

  // 1. 前日リマインド: 明日の予約
  const tomorrow = addDays(today, 1);
  const tomorrowRes = await db.query.reservations.findMany({
    where: and(eq(reservations.date, tomorrow), eq(reservations.status, "booked")),
    with: { customer: true, menus: true },
  });
  for (const r of tomorrowRes) {
    if (!r.customer.allowContact) continue;
    tasks.push({
      dedupeKey: `reminder:${r.id}`,
      kind: "reminder",
      customerId: r.customerId,
      reservationId: r.id,
      dueDate: today,
      body: renderTemplate(s.templates.reminder, {
        ...base,
        name: r.customer.name,
        date: formatDateJa(r.date),
        time: minToHm(r.startMin),
        menu: menuLabel(r.menus),
      }),
    });
  }

  // 2. 来店翌日のお礼: 昨日(以前)会計済みで、まだお礼を作っていない予約(直近3日分)
  const recentDone = await db.query.reservations.findMany({
    where: and(
      gte(reservations.date, addDays(today, -3)),
      lte(reservations.date, addDays(today, -1)),
      eq(reservations.status, "done"),
    ),
    with: { customer: true, menus: true, sale: { with: { items: true } } },
  });
  for (const r of recentDone) {
    if (!r.customer.allowContact) continue;
    tasks.push({
      dedupeKey: `thanks:${r.id}`,
      kind: "thanks",
      customerId: r.customerId,
      reservationId: r.id,
      dueDate: addDays(r.date, 1),
      body: renderTemplate(s.templates.thanks, { ...base, name: r.customer.name, menu: visitLabel(r) }),
    });
  }

  // 3. 再来店フォロー
  const candidates = findRevisitCandidates(await loadVisitInfo(today), today, s.defaultCycleDays);
  const names = new Map(
    candidates.length
      ? (
          await db
            .select({ id: customers.id, name: customers.name })
            .from(customers)
            .where(inArray(customers.id, candidates.map((c) => c.customerId)))
        ).map((c) => [c.id, c.name])
      : [],
  );
  // 次回予約が入った・再来店した等で対象外になったフォローは取り下げる
  const revisitKeys = candidates.map((c) => `revisit:${c.customerId}:${c.lastVisitDate}`);
  await db
    .update(messageTasks)
    .set({ status: "skipped", sentAt: new Date().toISOString() })
    .where(
      and(
        eq(messageTasks.kind, "revisit"),
        eq(messageTasks.status, "pending"),
        revisitKeys.length ? notInArray(messageTasks.dedupeKey, revisitKeys) : undefined,
      ),
    );
  for (const c of candidates) {
    const name = names.get(c.customerId);
    if (!name) continue;
    tasks.push({
      dedupeKey: `revisit:${c.customerId}:${c.lastVisitDate}`,
      kind: "revisit",
      customerId: c.customerId,
      dueDate: today,
      body: renderTemplate(s.templates.revisit, {
        ...base,
        name,
        lastMenu: c.lastMenuNames.join("・"),
        days: c.daysSince,
      }),
    });
  }

  // 4. 誕生月
  const withBirthday = await db
    .select()
    .from(customers)
    .where(and(eq(customers.allowContact, true), sql`substr(${customers.birthday}, 6, 2) = ${today.slice(5, 7)}`));
  for (const c of withBirthday) {
    if (!isBirthdayMonth(c.birthday, today)) continue;
    tasks.push({
      dedupeKey: `birthday:${c.id}:${today.slice(0, 4)}`,
      kind: "birthday",
      customerId: c.id,
      dueDate: `${today.slice(0, 7)}-01`,
      body: renderTemplate(s.templates.birthday, { ...base, name: c.name }),
    });
  }

  await expireStaleTasks(today);
  if (!tasks.length) return 0;
  const inserted = await db
    .insert(messageTasks)
    .values(tasks)
    .onConflictDoNothing({ target: messageTasks.dedupeKey })
    .returning({ id: messageTasks.id });
  return inserted.length;
}

/** 期限切れの案内を自動でスキップ(当日以降のリマインド・1週間以上前のお礼) */
async function expireStaleTasks(today: string) {
  const staleReminders = db
    .select({ id: reservations.id })
    .from(reservations)
    .where(lte(reservations.date, today));
  await db
    .update(messageTasks)
    .set({ status: "skipped", sentAt: new Date().toISOString() })
    .where(
      and(
        eq(messageTasks.status, "pending"),
        or(
          and(eq(messageTasks.kind, "reminder"), inArray(messageTasks.reservationId, staleReminders)),
          and(inArray(messageTasks.kind, ["thanks", "revisit"]), lt(messageTasks.dueDate, addDays(today, -7))),
          and(eq(messageTasks.kind, "birthday"), lt(messageTasks.dueDate, `${today.slice(0, 7)}-01`)),
        ),
      ),
    );
}

async function loadVisitInfo(today: string): Promise<VisitInfo[]> {
  // 顧客ごとの最終来店(会計済み予約)
  const last = await db
    .select({ customerId: reservations.customerId, lastDate: sql<string>`max(${reservations.date})` })
    .from(reservations)
    .where(and(eq(reservations.status, "done"), lte(reservations.date, today)))
    .groupBy(reservations.customerId);
  if (!last.length) return [];

  const ids = last.map((l) => l.customerId);
  const [lastRes, future, contact] = await Promise.all([
    db
      .select({
        customerId: reservations.customerId,
        date: reservations.date,
        name: reservationMenus.name,
        cycleDays: menus.cycleDays,
      })
      .from(reservations)
      .innerJoin(reservationMenus, eq(reservationMenus.reservationId, reservations.id))
      .leftJoin(menus, eq(menus.id, reservationMenus.menuId))
      .where(and(eq(reservations.status, "done"), inArray(reservations.customerId, ids))),
    db
      .selectDistinct({ customerId: reservations.customerId })
      .from(reservations)
      .where(
        and(
          gte(reservations.date, today),
          inArray(reservations.status, ["requested", "proposed", "booked", "checked_in", "in_service"]),
          inArray(reservations.customerId, ids),
        ),
      ),
    db.select({ id: customers.id, allowContact: customers.allowContact }).from(customers).where(inArray(customers.id, ids)),
  ]);

  const futureSet = new Set(future.map((f) => f.customerId));
  const contactMap = new Map(contact.map((c) => [c.id, c.allowContact]));

  return last.map((l) => {
    const items = lastRes.filter((r) => r.customerId === l.customerId && r.date === l.lastDate);
    const cycles = items.map((i) => i.cycleDays).filter((c): c is number => c != null);
    return {
      customerId: l.customerId,
      lastVisitDate: l.lastDate,
      lastMenuNames: [...new Set(items.map((i) => i.name))],
      cycleDays: cycles.length ? Math.min(...cycles) : null,
      hasFutureReservation: futureSet.has(l.customerId),
      allowContact: contactMap.get(l.customerId) ?? false,
    };
  });
}

export async function getPendingTasks(today: string) {
  return db.query.messageTasks.findMany({
    where: and(eq(messageTasks.status, "pending"), lte(messageTasks.dueDate, today)),
    orderBy: [asc(messageTasks.kind), asc(messageTasks.dueDate)],
    with: { customer: true, reservation: true },
  });
}
export type PendingTask = Awaited<ReturnType<typeof getPendingTasks>>[number];

export async function getRecentDoneTasks() {
  return db.query.messageTasks.findMany({
    where: inArray(messageTasks.status, ["sent", "skipped"]),
    orderBy: [desc(messageTasks.sentAt), desc(messageTasks.id)],
    with: { customer: true },
    limit: 30,
  });
}

export async function countPendingByKind(today: string) {
  const rows = await db
    .select({ kind: messageTasks.kind, n: sql<number>`count(*)` })
    .from(messageTasks)
    .where(and(eq(messageTasks.status, "pending"), lte(messageTasks.dueDate, today)))
    .groupBy(messageTasks.kind);
  return Object.fromEntries(rows.map((r) => [r.kind, r.n])) as Partial<Record<(typeof rows)[number]["kind"], number>>;
}

/** 予約の変更・キャンセル時に、古い内容の未送信リマインドを取り消す */
export async function discardPendingReminder(reservationId: number) {
  await db
    .delete(messageTasks)
    .where(
      and(
        eq(messageTasks.reservationId, reservationId),
        eq(messageTasks.kind, "reminder"),
        eq(messageTasks.status, "pending"),
      ),
    );
}

export const MESSAGE_KIND_LABELS = {
  reminder: "前日リマインド",
  thanks: "来店お礼",
  revisit: "再来店フォロー",
  birthday: "誕生月",
} as const;
