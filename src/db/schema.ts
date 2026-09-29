import { relations, sql } from "drizzle-orm";
import { integer, sqliteTable, text, uniqueIndex, index } from "drizzle-orm/sqlite-core";

// 日時の扱い:
// - 予約は「日付(YYYY-MM-DD, JST)」+「開始/終了(0時からの分)」で持つ。タイムライン表示と重複判定が単純になる
// - 作成日時などの記録系は ISO 文字列(UTC)
// - 金額はすべて整数(円)

const createdAt = () =>
  text("created_at")
    .notNull()
    .default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`);

export const customers = sqliteTable(
  "customers",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    name: text("name").notNull(),
    kana: text("kana"),
    phone: text("phone"),
    email: text("email"),
    birthday: text("birthday"), // YYYY-MM-DD
    source: text("source"), // 来店のきっかけ
    notes: text("notes"), // 好み・注意事項など
    allowContact: integer("allow_contact", { mode: "boolean" }).notNull().default(true),
    createdAt: createdAt(),
  },
  (t) => [index("customers_phone_idx").on(t.phone)],
);

export const menus = sqliteTable("menus", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  category: text("category").notNull(), // cut / color / perm / treatment / other
  price: integer("price").notNull(),
  durationMin: integer("duration_min").notNull(),
  cycleDays: integer("cycle_days"), // 再来店目安(日)
  active: integer("active", { mode: "boolean" }).notNull().default(true),
  sortOrder: integer("sort_order").notNull().default(0),
});

export const RESERVATION_STATUSES = ["booked", "in_service", "done", "cancelled", "no_show"] as const;
export type ReservationStatus = (typeof RESERVATION_STATUSES)[number];

export const RESERVATION_CHANNELS = ["phone", "walk_in", "line", "web"] as const;
export type ReservationChannel = (typeof RESERVATION_CHANNELS)[number];

export const reservations = sqliteTable(
  "reservations",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    customerId: integer("customer_id")
      .notNull()
      .references(() => customers.id),
    date: text("date").notNull(), // YYYY-MM-DD (JST)
    startMin: integer("start_min").notNull(),
    endMin: integer("end_min").notNull(),
    status: text("status", { enum: RESERVATION_STATUSES }).notNull().default("booked"),
    channel: text("channel", { enum: RESERVATION_CHANNELS }).notNull().default("phone"),
    note: text("note"),
    createdAt: createdAt(),
  },
  (t) => [index("reservations_date_idx").on(t.date), index("reservations_customer_idx").on(t.customerId)],
);

// 予約時点のメニュー名・料金を保存しておく(後でメニュー価格を変えても履歴が変わらない)
export const reservationMenus = sqliteTable("reservation_menus", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  reservationId: integer("reservation_id")
    .notNull()
    .references(() => reservations.id, { onDelete: "cascade" }),
  menuId: integer("menu_id").references(() => menus.id),
  name: text("name").notNull(),
  category: text("category").notNull(),
  price: integer("price").notNull(),
  durationMin: integer("duration_min").notNull(),
});

export const kartes = sqliteTable("kartes", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  reservationId: integer("reservation_id")
    .notNull()
    .unique()
    .references(() => reservations.id, { onDelete: "cascade" }),
  customerId: integer("customer_id")
    .notNull()
    .references(() => customers.id),
  treatment: text("treatment"), // 施術内容
  recipe: text("recipe"), // 薬剤・レシピ
  memo: text("memo"), // 会話・次回提案など
  createdAt: createdAt(),
});

export const PAYMENT_METHODS = ["cash", "card", "qr", "other"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const sales = sqliteTable(
  "sales",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    reservationId: integer("reservation_id").references(() => reservations.id),
    customerId: integer("customer_id").references(() => customers.id),
    date: text("date").notNull(), // YYYY-MM-DD (JST)
    paymentMethod: text("payment_method", { enum: PAYMENT_METHODS }).notNull(),
    total: integer("total").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("sales_date_idx").on(t.date), uniqueIndex("sales_reservation_uq").on(t.reservationId)],
);

export const SALE_ITEM_KINDS = ["service", "product", "discount"] as const;
export type SaleItemKind = (typeof SALE_ITEM_KINDS)[number];

export const saleItems = sqliteTable("sale_items", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  saleId: integer("sale_id")
    .notNull()
    .references(() => sales.id, { onDelete: "cascade" }),
  kind: text("kind", { enum: SALE_ITEM_KINDS }).notNull(),
  name: text("name").notNull(),
  amount: integer("amount").notNull(), // 割引はマイナス
  menuId: integer("menu_id").references(() => menus.id), // 施術行の元メニュー
  promotionId: integer("promotion_id").references(() => promotions.id), // セット割の割引行
});

// セット価格のプロモーション (mix & match)
// 各スロットのいずれかのメニューを1つずつ選ぶと、対象メニューの合計がセット価格になる
// 例: スロット1 = [カット], スロット2 = [カラー, リタッチカラー] → ¥11,000
export const promotions = sqliteTable("promotions", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  setPrice: integer("set_price").notNull(),
  startDate: text("start_date"), // YYYY-MM-DD (null = 制限なし)
  endDate: text("end_date"),
  active: integer("active", { mode: "boolean" }).notNull().default(true),
  note: text("note"),
  createdAt: createdAt(),
});

export const promotionItems = sqliteTable(
  "promotion_items",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    promotionId: integer("promotion_id")
      .notNull()
      .references(() => promotions.id, { onDelete: "cascade" }),
    slot: integer("slot").notNull(), // 0, 1, 2...
    menuId: integer("menu_id")
      .notNull()
      .references(() => menus.id),
  },
  (t) => [uniqueIndex("promotion_items_uq").on(t.promotionId, t.slot, t.menuId)],
);

export const dailyReports = sqliteTable("daily_reports", {
  date: text("date").primaryKey(),
  snapshot: text("snapshot", { mode: "json" }).notNull(),
  closedAt: text("closed_at").notNull(),
});

export const MESSAGE_KINDS = ["reminder", "thanks", "revisit", "birthday"] as const;
export type MessageKind = (typeof MESSAGE_KINDS)[number];

export const MESSAGE_STATUSES = ["pending", "sent", "skipped"] as const;
export type MessageStatus = (typeof MESSAGE_STATUSES)[number];

export const messageTasks = sqliteTable(
  "message_tasks",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    // 同じ案内を二重に作らないためのキー (例: "reminder:12", "revisit:5:2026-10-01")
    dedupeKey: text("dedupe_key").notNull().unique(),
    kind: text("kind", { enum: MESSAGE_KINDS }).notNull(),
    customerId: integer("customer_id")
      .notNull()
      .references(() => customers.id),
    reservationId: integer("reservation_id").references(() => reservations.id),
    dueDate: text("due_date").notNull(),
    body: text("body").notNull(),
    status: text("status", { enum: MESSAGE_STATUSES }).notNull().default("pending"),
    channel: text("channel"),
    sentAt: text("sent_at"),
    createdAt: createdAt(),
  },
  (t) => [index("message_tasks_status_idx").on(t.status, t.dueDate)],
);

export const settings = sqliteTable("settings", {
  key: text("key").primaryKey(),
  value: text("value", { mode: "json" }).notNull(),
});

// ---- relations (db.query で with を使うため) ----

export const customersRelations = relations(customers, ({ many }) => ({
  reservations: many(reservations),
  kartes: many(kartes),
  sales: many(sales),
}));

export const reservationsRelations = relations(reservations, ({ one, many }) => ({
  customer: one(customers, { fields: [reservations.customerId], references: [customers.id] }),
  menus: many(reservationMenus),
  karte: one(kartes, { fields: [reservations.id], references: [kartes.reservationId] }),
  sale: one(sales, { fields: [reservations.id], references: [sales.reservationId] }),
}));

export const reservationMenusRelations = relations(reservationMenus, ({ one }) => ({
  reservation: one(reservations, { fields: [reservationMenus.reservationId], references: [reservations.id] }),
}));

export const kartesRelations = relations(kartes, ({ one }) => ({
  reservation: one(reservations, { fields: [kartes.reservationId], references: [reservations.id] }),
  customer: one(customers, { fields: [kartes.customerId], references: [customers.id] }),
}));

export const salesRelations = relations(sales, ({ one, many }) => ({
  reservation: one(reservations, { fields: [sales.reservationId], references: [reservations.id] }),
  customer: one(customers, { fields: [sales.customerId], references: [customers.id] }),
  items: many(saleItems),
}));

export const saleItemsRelations = relations(saleItems, ({ one }) => ({
  sale: one(sales, { fields: [saleItems.saleId], references: [sales.id] }),
}));

export const messageTasksRelations = relations(messageTasks, ({ one }) => ({
  customer: one(customers, { fields: [messageTasks.customerId], references: [customers.id] }),
  reservation: one(reservations, { fields: [messageTasks.reservationId], references: [reservations.id] }),
}));

export const promotionsRelations = relations(promotions, ({ many }) => ({
  items: many(promotionItems),
}));

export const promotionItemsRelations = relations(promotionItems, ({ one }) => ({
  promotion: one(promotions, { fields: [promotionItems.promotionId], references: [promotions.id] }),
  menu: one(menus, { fields: [promotionItems.menuId], references: [menus.id] }),
}));
