import { relations, sql } from "drizzle-orm";
import { blob, integer, real, sqliteTable, text, uniqueIndex, index } from "drizzle-orm/sqlite-core";
import type { LpDoc } from "@/lp/public-edge";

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
    // Web 予約の LINE ログイン(LINE Login の sub = ユーザー ID)
    lineUserId: text("line_user_id"),
    lineName: text("line_name"),
    linePictureUrl: text("line_picture_url"),
    createdAt: createdAt(),
  },
  (t) => [index("customers_phone_idx").on(t.phone), uniqueIndex("customers_line_user_uq").on(t.lineUserId)],
);

/** 施術の 1 工程。free = 放置などスタッフの手が空く(別のお客様を入れられる) */
export type ServiceStep = { name: string; durationMin: number; free: boolean };

// スタッフ(施術者)。0〜1 人なら従来どおり 1 レーン、2 人以上でタイムラインが担当ごとのレーンになる
export const staff = sqliteTable("staff", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  role: text("role"), // スタイリスト / アシスタント など(任意)
  color: text("color"), // レーンの色(任意。タグ色の名前)
  active: integer("active", { mode: "boolean" }).notNull().default(true),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: createdAt(),
});

export const menus = sqliteTable("menus", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  category: text("category").notNull(), // cut / color / perm / treatment / other
  price: integer("price").notNull(),
  durationMin: integer("duration_min").notNull(),
  cycleDays: integer("cycle_days"), // 再来店目安(日)
  // 放置時間(旧形式): 開始から processStartMin 分後から processMin 分間は手が空く。steps があればそちらを使う
  processStartMin: integer("process_start_min"),
  processMin: integer("process_min"),
  // 施術の工程(名前・分数・手が空くか)。予約時にコピーされ、予約ごとに分数を変えられる
  steps: text("steps", { mode: "json" }).$type<ServiceStep[]>(),
  bookable: integer("bookable", { mode: "boolean" }).notNull().default(true), // Web 予約に出す
  description: text("description"), // Web 予約での説明
  active: integer("active", { mode: "boolean" }).notNull().default(true),
  sortOrder: integer("sort_order").notNull().default(0),
  // 会計で合計に対する割引(% / 円)の対象金額に含めない
  discountExempt: integer("discount_exempt", { mode: "boolean" }).notNull().default(false),
  // サブスクメニュー: 加入中のお客様だけが 0 円で予約できる(price は月額)。登録・解除は外部の決済ページ
  isSubscription: integer("is_subscription", { mode: "boolean" }).notNull().default(false),
  subscribeUrl: text("subscribe_url"),
  cancelUrl: text("cancel_url"),
});

// サブスクの加入(1 人が複数のプランに入れる)。開始日から 30 日ごとに 1 回使える
// active = 加入中(30 日ごとに自動で補充) / suspended = 支払い未確認で停止 / cancelled = 解約(解約日を含む期間の最後まで使える)
export const SUBSCRIPTION_STATUSES = ["active", "suspended", "cancelled"] as const;
export type SubscriptionStatus = (typeof SUBSCRIPTION_STATUSES)[number];

export const customerSubscriptions = sqliteTable(
  "customer_subscriptions",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    customerId: integer("customer_id")
      .notNull()
      .references(() => customers.id, { onDelete: "cascade" }),
    menuId: integer("menu_id")
      .notNull()
      .references(() => menus.id),
    startDate: text("start_date").notNull(), // YYYY-MM-DD(支払い開始日)
    status: text("status", { enum: SUBSCRIPTION_STATUSES }).notNull().default("active"),
    suspendedOn: text("suspended_on"), // 停止した日
    cancelledOn: text("cancelled_on"), // 解約した日
    cancelledBy: text("cancelled_by", { enum: ["customer", "staff"] }),
    note: text("note"),
    createdAt: createdAt(),
  },
  (t) => [index("customer_subscriptions_customer_idx").on(t.customerId)],
);

// requested = Web 予約のリクエスト(承認待ち。枠は押さえる) / proposed = サロンから別の日時を提案中(提案した枠を押さえる) / declined = お断り
// checked_in = 来店済み(チェックイン機能で受付済み。施術開始前)
export const RESERVATION_STATUSES = ["requested", "proposed", "booked", "checked_in", "in_service", "done", "cancelled", "no_show", "declined"] as const;
export type ReservationStatus = (typeof RESERVATION_STATUSES)[number];

export const RESERVATION_CHANNELS = ["phone", "walk_in", "line", "web"] as const;
export type ReservationChannel = (typeof RESERVATION_CHANNELS)[number];

export const CHECKIN_METHODS = ["self", "staff"] as const;
export type CheckinMethod = (typeof CHECKIN_METHODS)[number];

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
    request: text("request", { mode: "json" }).$type<BookingAnswers>(), // Web 予約のアンケート回答
    statusNote: text("status_note"), // お断り・キャンセルの理由、日時提案のひとこと(お客様にも表示)
    proposedFrom: text("proposed_from", { mode: "json" }).$type<{ date: string; startMin: number; endMin: number }>(), // 日時提案前のお客様の希望
    staffId: integer("staff_id").references(() => staff.id, { onDelete: "set null" }), // 担当(スタッフ登録があるとき)
    color: text("color"), // タイムラインの色をこの予約だけ変える(タグ色の名前)。null = 先頭メニューのカテゴリ色
    checkedInAt: text("checked_in_at"), // チェックイン(来店)した日時(ISO)
    checkinMethod: text("checkin_method", { enum: CHECKIN_METHODS }), // self = お客様のスマホから / staff = スタッフが手動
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
  processStartMin: integer("process_start_min"),
  processMin: integer("process_min"),
  steps: text("steps", { mode: "json" }).$type<ServiceStep[]>(), // 予約時点の工程(予約ごとに分数を変えられる)
  // true = この予約で工程を個別に調整した(steps を使う)。false = メニュー設定の現在の工程に追従する
  stepsCustom: integer("steps_custom", { mode: "boolean" }).notNull().default(false),
});

/** Web 予約フォームの回答 */
export type BookingAnswers = {
  firstVisit?: boolean;
  // 設定で編集できる事前アンケートの回答(質問の id と、回答時点の質問文を一緒に保存)
  items?: { id: string; label: string; value: string | string[] }[];
  // 以前の固定アンケートの保存形式(古い予約の表示用)
  hairLength?: string;
  recentTreatments?: string[];
  concerns?: string[];
  source?: string;
};

// 予約を受け付けない時間帯(臨時休業・休憩・用事など)。Web 予約の空き判定に使う
export const scheduleBlocks = sqliteTable(
  "schedule_blocks",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    date: text("date").notNull(),
    startMin: integer("start_min").notNull(),
    endMin: integer("end_min").notNull(),
    note: text("note"),
    createdAt: createdAt(),
  },
  (t) => [index("schedule_blocks_date_idx").on(t.date)],
);

// お客様が予約に添えた参考画像(Vercel Blob に保存。URL は /api/book/photos/[id] 経由で本人とオーナーだけに返す)
export const reservationPhotos = sqliteTable(
  "reservation_photos",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    reservationId: integer("reservation_id")
      .notNull()
      .references(() => reservations.id, { onDelete: "cascade" }),
    customerId: integer("customer_id")
      .notNull()
      .references(() => customers.id, { onDelete: "cascade" }),
    url: text("url").notNull(),
    contentType: text("content_type").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("reservation_photos_reservation_idx").on(t.reservationId)],
);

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

// 施術前の同意書(カラー・パーマなど種類ごと)。お客様が店のタブレットで署名し、その予約のカルテに添付する。1 予約につき種類ごとに 1 件
export const consents = sqliteTable(
  "consents",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    reservationId: integer("reservation_id")
      .notNull()
      .references(() => reservations.id, { onDelete: "cascade" }),
    customerId: integer("customer_id")
      .notNull()
      .references(() => customers.id, { onDelete: "cascade" }),
    typeId: text("type_id").notNull().default("color"), // 同意書の種類(設定の id)。既存の行は最初の種類(カラー)扱い
    title: text("title").notNull(), // 署名時点の同意書タイトル(後で文面を変えても記録は変わらない)
    body: text("body").notNull(), // 署名時点の本文
    signedName: text("signed_name").notNull(), // お客様が入力した氏名
    signature: text("signature").notNull(), // 署名画像(PNG の data URL)
    signedAt: text("signed_at").notNull(), // ISO 8601
    createdAt: createdAt(),
  },
  (t) => [index("consents_customer_idx").on(t.customerId), uniqueIndex("consents_reservation_type_uq").on(t.reservationId, t.typeId)],
);

// ---- チェックイン(NFC / QR から来店受付) ----
// waiting = 予約がなく受付待ち(スタッフが当日の予定に入れる) / linked = 予約に紐付いた / dismissed = 取り下げ
export const CHECKIN_STATUSES = ["waiting", "linked", "dismissed"] as const;
export type CheckinStatus = (typeof CHECKIN_STATUSES)[number];

export const checkins = sqliteTable(
  "checkins",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    customerId: integer("customer_id")
      .notNull()
      .references(() => customers.id, { onDelete: "cascade" }),
    reservationId: integer("reservation_id").references(() => reservations.id, { onDelete: "set null" }),
    date: text("date").notNull(), // YYYY-MM-DD (JST)
    method: text("method", { enum: CHECKIN_METHODS }).notNull(),
    status: text("status", { enum: CHECKIN_STATUSES }).notNull(),
    note: text("note"),
    createdAt: createdAt(),
    resolvedAt: text("resolved_at"),
  },
  (t) => [
    index("checkins_date_idx").on(t.date, t.status),
    index("checkins_customer_idx").on(t.customerId),
    // 同じお客様の受付待ちは 1 日 1 件まで(二重タッチ対策)
    uniqueIndex("checkins_waiting_uq")
      .on(t.customerId, t.date)
      .where(sql`status = 'waiting'`),
  ],
);

// 監査ログ(すべての操作・ログイン・書き出し・自動処理)。actor は "owner" / "staff" / "customer:{id}" / "system"。
// category は action の接頭辞から決まる(src/lib/domain/audit.ts)。Godmode の「監査ログ」で絞り込む
export const auditLogs = sqliteTable(
  "audit_logs",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    actor: text("actor").notNull(),
    action: text("action").notNull(),
    targetType: text("target_type").notNull(),
    targetId: integer("target_id"),
    details: text("details", { mode: "json" }).$type<Record<string, unknown>>(),
    category: text("category").notNull().default("system"),
    createdAt: createdAt(),
  },
  (t) => [index("audit_logs_created_idx").on(t.createdAt), index("audit_logs_category_idx").on(t.category, t.createdAt)],
);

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
  discountExempt: integer("discount_exempt", { mode: "boolean" }).notNull().default(false), // 割引の対象金額に含めない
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

// 日報の収入・支出の調整(売上以外のお金の出入り。例: 雑収入、釣銭補充、消耗品の現金購入)
export const CASH_ENTRY_KINDS = ["income", "expense"] as const;
export type CashEntryKind = (typeof CASH_ENTRY_KINDS)[number];

export const cashEntries = sqliteTable(
  "cash_entries",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    date: text("date").notNull(), // YYYY-MM-DD (JST)
    kind: text("kind", { enum: CASH_ENTRY_KINDS }).notNull(),
    category: text("category").notNull(), // 項目名
    amount: integer("amount").notNull(), // 正の数
    paymentMethod: text("payment_method", { enum: PAYMENT_METHODS }).notNull().default("cash"),
    note: text("note"),
    createdAt: createdAt(),
  },
  (t) => [index("cash_entries_date_idx").on(t.date)],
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

// 公式 LINE アカウントから送ったメッセージの履歴(予約の確定・お断り、連絡キュー、個別メッセージ)
export const LINE_MESSAGE_KINDS = ["requested", "confirmed", "declined", "proposed", "task", "custom", "receipt"] as const;
export type LineMessageKind = (typeof LINE_MESSAGE_KINDS)[number];
// sent = Messaging API(Push)で送信 / failed = Push 失敗 / draft = 文面を用意して管理画面のチャットでの返信待ち / manual = チャットで返信済み
export const LINE_MESSAGE_STATUSES = ["sent", "failed", "draft", "manual"] as const;
export type LineMessageStatus = (typeof LINE_MESSAGE_STATUSES)[number];

export const lineMessages = sqliteTable(
  "line_messages",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    customerId: integer("customer_id")
      .notNull()
      .references(() => customers.id, { onDelete: "cascade" }),
    reservationId: integer("reservation_id").references(() => reservations.id, { onDelete: "set null" }),
    kind: text("kind", { enum: LINE_MESSAGE_KINDS }).notNull(),
    body: text("body").notNull(),
    status: text("status", { enum: LINE_MESSAGE_STATUSES }).notNull(),
    error: text("error"),
    createdAt: createdAt(),
  },
  (t) => [index("line_messages_customer_idx").on(t.customerId), index("line_messages_reservation_idx").on(t.reservationId)],
);

// SMS(SMSLINK の API 版 CPaaS NOW)で送った記録。結果は Webhook か結果取得 API で更新する
export const SMS_KINDS = ["requested", "confirmed", "declined", "proposed", "task", "custom", "test"] as const;
export type SmsKind = (typeof SMS_KINDS)[number];
export const SMS_STATUSES = ["accepted", "delivered", "failed"] as const;
export type SmsStatus = (typeof SMS_STATUSES)[number];

export const smsMessages = sqliteTable(
  "sms_messages",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    customerId: integer("customer_id").references(() => customers.id, { onDelete: "set null" }), // テスト送信は null
    reservationId: integer("reservation_id").references(() => reservations.id, { onDelete: "set null" }),
    messageTaskId: integer("message_task_id").references(() => messageTasks.id, { onDelete: "set null" }),
    kind: text("kind", { enum: SMS_KINDS }).notNull(),
    to: text("to").notNull(),
    body: text("body").notNull(),
    status: text("status", { enum: SMS_STATUSES }).notNull(),
    deliveryOrderId: integer("delivery_order_id"),
    carrier: text("carrier"),
    usageCount: integer("usage_count"), // 課金される通数(届いたときに確定)
    error: text("error"),
    deliveredAt: text("delivered_at"),
    createdAt: createdAt(),
  },
  (t) => [
    index("sms_messages_customer_idx").on(t.customerId),
    index("sms_messages_order_idx").on(t.deliveryOrderId),
    index("sms_messages_created_idx").on(t.createdAt),
  ],
);

export const settings = sqliteTable("settings", {
  key: text("key").primaryKey(),
  value: text("value", { mode: "json" }).notNull(),
});

// ---- 在庫 ----
// 在庫数・使用量は小数可(0.5本 など)。単価は整数(円)

export const suppliers = sqliteTable("suppliers", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  contactName: text("contact_name"), // 担当者
  phone: text("phone"),
  email: text("email"),
  website: text("website"),
  address: text("address"),
  terms: text("terms"), // 締め・支払・発注方法など
  notes: text("notes"),
  active: integer("active", { mode: "boolean" }).notNull().default(true),
  createdAt: createdAt(),
});

export const itemCategories = sqliteTable("item_categories", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull().unique(),
  sortOrder: integer("sort_order").notNull().default(0),
});

// 種別: 施術材料(カラー剤など) / 店販品 / 備品・消耗品
export const ITEM_KINDS = ["material", "retail", "supply"] as const;
export type ItemKind = (typeof ITEM_KINDS)[number];

export const inventoryItems = sqliteTable(
  "inventory_items",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    name: text("name").notNull(),
    kind: text("kind", { enum: ITEM_KINDS }).notNull().default("material"),
    categoryId: integer("category_id").references(() => itemCategories.id, { onDelete: "set null" }),
    supplierId: integer("supplier_id").references(() => suppliers.id, { onDelete: "set null" }),
    barcode: text("barcode").unique(), // JAN など
    sku: text("sku"), // 品番
    unit: text("unit").notNull().default("個"), // 在庫を数える単位(本・個・箱)
    contentAmount: real("content_amount"), // 1単位あたりの内容量(例: 80)
    contentUnit: text("content_unit"), // 内容量の単位(例: g)
    cost: integer("cost").notNull().default(0), // 仕入単価(1単位あたり・円)
    price: integer("price"), // 販売価格(店販品)
    discountExempt: integer("discount_exempt", { mode: "boolean" }).notNull().default(false), // 会計の割引の対象金額に含めない
    reorderPoint: real("reorder_point").notNull().default(0), // これ以下で発注
    stock: real("stock").notNull().default(0), // 現在庫(stock_movements の合計)
    active: integer("active", { mode: "boolean" }).notNull().default(true),
    notes: text("notes"),
    createdAt: createdAt(),
  },
  (t) => [index("inventory_items_category_idx").on(t.categoryId)],
);

export const SLIP_SOURCES = ["manual", "ocr"] as const;

// 仕入伝票(納品書・レシート)。保存した時点で在庫に加算する
export const purchaseSlips = sqliteTable(
  "purchase_slips",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    supplierId: integer("supplier_id").references(() => suppliers.id, { onDelete: "set null" }),
    purchaseDate: text("purchase_date").notNull(), // YYYY-MM-DD
    slipNo: text("slip_no"),
    total: integer("total").notNull().default(0),
    note: text("note"),
    photoUrl: text("photo_url"),
    source: text("source", { enum: SLIP_SOURCES }).notNull().default("manual"),
    createdAt: createdAt(),
  },
  (t) => [index("purchase_slips_date_idx").on(t.purchaseDate)],
);

export const purchaseLines = sqliteTable("purchase_lines", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  slipId: integer("slip_id")
    .notNull()
    .references(() => purchaseSlips.id, { onDelete: "cascade" }),
  itemId: integer("item_id").references(() => inventoryItems.id, { onDelete: "set null" }),
  name: text("name").notNull(), // 伝票上の品名
  quantity: real("quantity").notNull(),
  unitCost: integer("unit_cost").notNull(),
  amount: integer("amount").notNull(),
});

export const MOVEMENT_KINDS = ["purchase", "stocktake", "adjust", "use"] as const;
export type MovementKind = (typeof MOVEMENT_KINDS)[number];

export const stockMovements = sqliteTable(
  "stock_movements",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    itemId: integer("item_id")
      .notNull()
      .references(() => inventoryItems.id, { onDelete: "cascade" }),
    date: text("date").notNull(),
    kind: text("kind", { enum: MOVEMENT_KINDS }).notNull(),
    quantity: real("quantity").notNull(), // 増減(+/-)
    refId: integer("ref_id"), // 伝票ID・棚卸しID
    note: text("note"),
    createdAt: createdAt(),
  },
  (t) => [index("stock_movements_item_idx").on(t.itemId, t.date)],
);

export const STOCKTAKE_STATUSES = ["open", "closed"] as const;

export const stocktakes = sqliteTable("stocktakes", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  date: text("date").notNull(),
  status: text("status", { enum: STOCKTAKE_STATUSES }).notNull().default("open"),
  note: text("note"),
  closedAt: text("closed_at"),
  createdAt: createdAt(),
});

export const stocktakeCounts = sqliteTable(
  "stocktake_counts",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    stocktakeId: integer("stocktake_id")
      .notNull()
      .references(() => stocktakes.id, { onDelete: "cascade" }),
    itemId: integer("item_id")
      .notNull()
      .references(() => inventoryItems.id, { onDelete: "cascade" }),
    expected: real("expected").notNull(), // 帳簿上の数(確定時に再計算)
    counted: real("counted").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (t) => [uniqueIndex("stocktake_counts_uq").on(t.stocktakeId, t.itemId)],
);

// メニュー1回あたりの使用材料(原価計算用)。amount は内容量の単位(なければ在庫単位)
export const menuMaterials = sqliteTable(
  "menu_materials",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    menuId: integer("menu_id")
      .notNull()
      .references(() => menus.id, { onDelete: "cascade" }),
    itemId: integer("item_id")
      .notNull()
      .references(() => inventoryItems.id, { onDelete: "cascade" }),
    amount: real("amount").notNull(),
  },
  (t) => [uniqueIndex("menu_materials_uq").on(t.menuId, t.itemId)],
);

// ---- relations (db.query で with を使うため) ----

export const customersRelations = relations(customers, ({ many }) => ({
  reservations: many(reservations),
  kartes: many(kartes),
  sales: many(sales),
  subscriptions: many(customerSubscriptions),
}));

export const customerSubscriptionsRelations = relations(customerSubscriptions, ({ one }) => ({
  customer: one(customers, { fields: [customerSubscriptions.customerId], references: [customers.id] }),
  menu: one(menus, { fields: [customerSubscriptions.menuId], references: [menus.id] }),
}));

export const reservationsRelations = relations(reservations, ({ one, many }) => ({
  customer: one(customers, { fields: [reservations.customerId], references: [customers.id] }),
  staff: one(staff, { fields: [reservations.staffId], references: [staff.id] }),
  menus: many(reservationMenus),
  karte: one(kartes, { fields: [reservations.id], references: [kartes.reservationId] }),
  sale: one(sales, { fields: [reservations.id], references: [sales.reservationId] }),
  photos: many(reservationPhotos),
  consents: many(consents),
  checkins: many(checkins),
}));

export const checkinsRelations = relations(checkins, ({ one }) => ({
  customer: one(customers, { fields: [checkins.customerId], references: [customers.id] }),
  reservation: one(reservations, { fields: [checkins.reservationId], references: [reservations.id] }),
}));

export const consentsRelations = relations(consents, ({ one }) => ({
  reservation: one(reservations, { fields: [consents.reservationId], references: [reservations.id] }),
  customer: one(customers, { fields: [consents.customerId], references: [customers.id] }),
}));

export const reservationPhotosRelations = relations(reservationPhotos, ({ one }) => ({
  reservation: one(reservations, { fields: [reservationPhotos.reservationId], references: [reservations.id] }),
}));

export const reservationMenusRelations = relations(reservationMenus, ({ one }) => ({
  reservation: one(reservations, { fields: [reservationMenus.reservationId], references: [reservations.id] }),
  menu: one(menus, { fields: [reservationMenus.menuId], references: [menus.id] }),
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

export const suppliersRelations = relations(suppliers, ({ many }) => ({
  items: many(inventoryItems),
  slips: many(purchaseSlips),
}));

export const itemCategoriesRelations = relations(itemCategories, ({ many }) => ({
  items: many(inventoryItems),
}));

export const inventoryItemsRelations = relations(inventoryItems, ({ one, many }) => ({
  category: one(itemCategories, { fields: [inventoryItems.categoryId], references: [itemCategories.id] }),
  supplier: one(suppliers, { fields: [inventoryItems.supplierId], references: [suppliers.id] }),
  movements: many(stockMovements),
}));

export const purchaseSlipsRelations = relations(purchaseSlips, ({ one, many }) => ({
  supplier: one(suppliers, { fields: [purchaseSlips.supplierId], references: [suppliers.id] }),
  lines: many(purchaseLines),
}));

export const purchaseLinesRelations = relations(purchaseLines, ({ one }) => ({
  slip: one(purchaseSlips, { fields: [purchaseLines.slipId], references: [purchaseSlips.id] }),
  item: one(inventoryItems, { fields: [purchaseLines.itemId], references: [inventoryItems.id] }),
}));

export const stockMovementsRelations = relations(stockMovements, ({ one }) => ({
  item: one(inventoryItems, { fields: [stockMovements.itemId], references: [inventoryItems.id] }),
}));

export const stocktakesRelations = relations(stocktakes, ({ many }) => ({
  counts: many(stocktakeCounts),
}));

export const stocktakeCountsRelations = relations(stocktakeCounts, ({ one }) => ({
  stocktake: one(stocktakes, { fields: [stocktakeCounts.stocktakeId], references: [stocktakes.id] }),
  item: one(inventoryItems, { fields: [stocktakeCounts.itemId], references: [inventoryItems.id] }),
}));

export const menuMaterialsRelations = relations(menuMaterials, ({ one }) => ({
  menu: one(menus, { fields: [menuMaterials.menuId], references: [menus.id] }),
  item: one(inventoryItems, { fields: [menuMaterials.itemId], references: [inventoryItems.id] }),
}));

// ---- LP(ランディングページ)。有料機能(Godmode でオン・オフ) ----
// 内容(セクションの並び・文章・配色)は JSON。draft = 編集中の下書き、published = お客様に見えている内容(null = 非公開)

export const lpPages = sqliteTable(
  "lp_pages",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    title: text("title").notNull(), // 管理画面での名前
    slug: text("slug").notNull(), // URL 名(半角の英小文字・数字・ハイフン)
    isHome: integer("is_home", { mode: "boolean" }).notNull().default(false), // 独自ドメインのトップ(/)に出す。1 件だけ
    draft: text("draft", { mode: "json" }).$type<LpDoc>().notNull(),
    published: text("published", { mode: "json" }).$type<LpDoc>(),
    publishedAt: text("published_at"),
    createdAt: createdAt(),
    updatedAt: text("updated_at").notNull(),
  },
  (t) => [uniqueIndex("lp_pages_slug_idx").on(t.slug)],
);

// 公開した版と、編集中の保存点(前の版に戻すため)
export const lpPageVersions = sqliteTable(
  "lp_page_versions",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    pageId: integer("page_id")
      .notNull()
      .references(() => lpPages.id, { onDelete: "cascade" }),
    doc: text("doc", { mode: "json" }).$type<LpDoc>().notNull(),
    actor: text("actor").notNull(), // owner / staff
    // publish = 公開した版 / auto = 編集中の自動の保存点 / manual = 手で作った保存点 / ai = AI の案を反映する前 / restore = 以前の版に戻す前
    kind: text("kind").notNull().default("publish"),
    label: text("label"), // 手で作った保存点の名前など(任意)
    createdAt: createdAt(),
  },
  (t) => [index("lp_page_versions_page_idx").on(t.pageId)],
);

// LP の写真(ブラウザで縮小してから保存。/site-assets/[id] で配信し、CDN に長くキャッシュさせる)。
// ID は推測されないランダムな文字列(下書きにだけ使っている写真を、番号を順にたどって見られないように)
export const lpAssets = sqliteTable(
  "lp_assets",
  {
    id: text("id").primaryKey(),
    pageId: integer("page_id")
      .notNull()
      .references(() => lpPages.id, { onDelete: "cascade" }),
    contentType: text("content_type").notNull(),
    size: integer("size").notNull(),
    data: blob("data", { mode: "buffer" }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("lp_assets_page_idx").on(t.pageId)],
);

// ---- Instagram・Google 連携(LP 作成に含まれる機能) ----

// 接続したアカウント(provider ごとに 1 つ)。アプリ(Meta・Google Cloud)は提供側の 1 つを全店で使い、
// ここには各店がログインして許可したときのトークンだけを持つ(画面には出さない・監査ログにも残さない)
export const socialConnections = sqliteTable("social_connections", {
  provider: text("provider", { enum: ["instagram", "google"] }).primaryKey(),
  accountId: text("account_id").notNull(), // Instagram のユーザー ID / Google の accounts/xxx
  accountName: text("account_name").notNull(), // Instagram の @名前 / Google のアカウント名
  locationName: text("location_name"), // Google: 選んだお店(locations/xxx)
  locationTitle: text("location_title"), // Google: お店の名前
  accessToken: text("access_token").notNull(),
  refreshToken: text("refresh_token"), // Google: アクセストークンを取り直すためのトークン
  tokenExpiresAt: text("token_expires_at"), // アクセストークンの期限(ISO)
  meta: text("meta", { mode: "json" }).$type<Record<string, unknown>>(), // フォロワー数・口コミ用 URL など(表示用)
  lastSyncAt: text("last_sync_at"), // 投稿・口コミを最後に取り込んだ日時
  syncStartedAt: text("sync_started_at"), // 取り込み中の目印(同時に何度も取り込まないため)
  lastError: text("last_error"), // 直近の失敗(画面に出す)
  connectedAt: text("connected_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

// Instagram の投稿の写真(Instagram の画像 URL は期限が切れるので、取り込んで /site-assets/ig/[id] で配信する)。
// 切断しても消さない(ギャラリーに取り込んだ写真が消えないように)
export const instagramMedia = sqliteTable(
  "instagram_media",
  {
    id: text("id").primaryKey(), // Instagram のメディア ID
    mediaType: text("media_type").notNull(), // IMAGE / VIDEO / CAROUSEL_ALBUM
    caption: text("caption"),
    permalink: text("permalink").notNull(),
    postedAt: text("posted_at").notNull(),
    contentType: text("content_type").notNull(),
    data: blob("data", { mode: "buffer" }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("instagram_media_posted_idx").on(t.postedAt)],
);

// Google の口コミ(Business Profile API から取り込む。返信もここに写す)
export const googleReviews = sqliteTable(
  "google_reviews",
  {
    id: text("id").primaryKey(), // reviewId
    name: text("name").notNull(), // accounts/x/locations/y/reviews/z(返信に使う)
    stars: integer("stars").notNull(),
    comment: text("comment"),
    reviewerName: text("reviewer_name"),
    createTime: text("create_time").notNull(),
    updateTime: text("update_time").notNull(),
    replyComment: text("reply_comment"),
    replyUpdateTime: text("reply_update_time"),
    seenAt: text("seen_at"), // 管理画面で見た日時(null = 新着)
    fetchedAt: text("fetched_at").notNull(),
  },
  (t) => [index("google_reviews_update_idx").on(t.updateTime)],
);

// Web 予約がどこから来たか(/book?from=instagram などのリンクから来て予約したとき)
export const reservationSources = sqliteTable("reservation_sources", {
  reservationId: integer("reservation_id")
    .primaryKey()
    .references(() => reservations.id, { onDelete: "cascade" }),
  source: text("source").notNull(),
  createdAt: createdAt(),
});

// 投稿用の認可は、既存の読み取り用 social_connections から独立させる。
// 管理者が認可を解除しても、投稿の履歴は元の送信先付きで保持する。
const publishingProvider = () => text("provider", { enum: ["instagram", "facebook", "x"] }).notNull();

export const publishingAccounts = sqliteTable(
  "publishing_accounts",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    provider: publishingProvider(),
    accountId: text("account_id").notNull(),
    displayName: text("display_name").notNull(),
    expiresAt: integer("expires_at"),
    ciphertext: text("ciphertext").notNull(),
  },
  (t) => [uniqueIndex("publishing_accounts_uq").on(t.provider, t.accountId)],
);

export const publishingPosts = sqliteTable(
  "publishing_posts",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    provider: publishingProvider(),
    accountId: text("account_id").notNull(),
    text: text("text").notNull(),
    imageUrl: text("image_url"),
    status: text("status", { enum: ["draft", "scheduled", "publishing", "published", "review", "cancelled"] })
      .notNull().default("draft"),
    scheduledAt: text("scheduled_at"),
    claimedAt: text("claimed_at"),
    createdAt: createdAt(),
    remoteId: text("remote_id"),
    error: text("error"),
  },
  (t) => [
    index("publishing_due_idx").on(t.status, t.scheduledAt),
    index("publishing_target_idx").on(t.provider, t.accountId, t.status),
  ],
);
