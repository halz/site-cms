// 監査ログ(Godmode 専用)のカテゴリ・操作名・差分。DB には触らない純関数
import type { TagTone } from "@/lib/labels";

/** 画面の絞り込みに常に出す分類(サイト作成の操作に合うもの) */
export const AUDIT_CURRENT_CATEGORIES = ["site", "login", "settings", "system"] as const;
/** サロン時代の分類。過去の記録(DB に保存済み)を読めるように残し、画面では、その分類の記録があるときだけ出す */
export const AUDIT_LEGACY_CATEGORIES = ["reservation", "customer", "business", "inventory"] as const;
export const AUDIT_CATEGORIES = [...AUDIT_CURRENT_CATEGORIES, ...AUDIT_LEGACY_CATEGORIES] as const;
export type AuditCategory = (typeof AUDIT_CATEGORIES)[number];

export const AUDIT_CATEGORY_LABELS: Record<AuditCategory, string> = {
  site: "サイト",
  login: "ログイン",
  settings: "設定",
  system: "システム",
  reservation: "予約・受付",
  customer: "顧客・連絡",
  business: "経営",
  inventory: "在庫",
};

/** カテゴリのチップの色(globals.css の --tag-* を使う) */
export const AUDIT_CATEGORY_TONES: Record<AuditCategory, TagTone> = {
  site: "green",
  reservation: "blue",
  customer: "purple",
  business: "green",
  inventory: "orange",
  login: "red",
  settings: "neutral",
  system: "yellow",
};

/** action の接頭辞(最初の「.」まで)→ カテゴリ */
const PREFIX_CATEGORY: Record<string, AuditCategory> = {
  login: "login",
  logout: "login",
  member: "login",
  reservation: "reservation",
  checkin: "reservation",
  booking: "reservation",
  consent: "reservation",
  customer: "customer",
  subscription: "customer",
  message: "customer",
  sale: "business",
  cash: "business",
  report: "business",
  promotion: "business",
  lp: "site",
  export: "business",
  inventory: "inventory",
  purchase: "inventory",
  stocktake: "inventory",
  supplier: "inventory",
  settings: "settings",
  social: "settings",
  menu: "settings",
  staff: "settings",
  permissions: "settings",
  system: "system",
};

/** 操作名の接頭辞を 1 つだけ上書きする分類(export.* はサロン時代の CSV が多いが、監査ログの書き出しは設定に入れる) */
const ACTION_CATEGORY: Record<string, AuditCategory> = { "export.audit": "settings" };

export function categoryOf(action: string): AuditCategory {
  return ACTION_CATEGORY[action] ?? PREFIX_CATEGORY[action.split(".")[0]] ?? "system";
}

/**
 * 画面・絞り込み・CSV で使う分類。保存済みの記録の分類(DB の category 列)は書き換えず、
 * 以前は「経営」に入っていた LP の操作などを、いまの分類で見せる。
 * (DB 側の絞り込みは data/audit.ts の categoryExpr が同じ規則で行う)
 */
export function effectiveCategory(action: string, stored: string): AuditCategory {
  const now = categoryOf(action);
  if ((AUDIT_CURRENT_CATEGORIES as readonly string[]).includes(now)) return now;
  return (AUDIT_CATEGORIES as readonly string[]).includes(stored) ? (stored as AuditCategory) : "system";
}

export const ACTION_LABELS: Record<string, string> = {
  // ログイン
  "login.success": "管理画面にログイン",
  "login.failure": "ログインに失敗（パスワード違い）",
  "login.locked": "ログインをロック（連続失敗）",
  "login.blocked": "ロック中のログインを拒否",
  logout: "管理画面からログアウト",
  "member.login": "お客様が LINE でログイン",
  "member.logout": "お客様がログアウト",
  // 予約・受付
  "reservation.create": "予約を登録",
  "reservation.update": "予約を変更",
  "reservation.status": "予約の状態を変更",
  "reservation.decline": "予約リクエストをお断り",
  "reservation.propose": "別の日時を提案",
  "reservation.karte": "カルテを保存",
  "reservation.delete": "予約を削除",
  "reservation.line_replied": "LINE で返信済みにする",
  "reservation.line_push": "予約の連絡を LINE で送信",
  "reservation.color": "予約の色を変更",
  "reservation.walk_in": "受付から当日の予約を作成",
  "reservation.menus": "当日のメニューを変更",
  "reservation.steps": "タイムラインで工程の分数を調整",
  "consent.sign": "同意書に署名",
  "checkin.self": "お客様がチェックイン",
  "checkin.staff": "スタッフがチェックイン",
  "checkin.dismiss": "受付待ちを取り下げ",
  "checkin.undo": "来店を取り消し(予約状態に戻す)",
  "booking.request": "お客様が Web で予約リクエスト",
  "booking.cancel": "お客様が Web で予約をキャンセル",
  "booking.proposal_accept": "お客様が提案の日時を承諾",
  "booking.proposal_decline": "お客様が提案の日時を辞退",
  "booking.photo_add": "お客様が参考画像を追加",
  "booking.photo_remove": "お客様が参考画像を削除",
  "booking.profile": "お客様がお客様情報を変更",
  // 顧客・連絡
  "customer.create": "顧客を登録",
  "customer.update": "顧客情報を変更",
  "customer.merge": "顧客をまとめる",
  "customer.line_send": "LINE を送信",
  "customer.line_chat": "LINE チャットでの返信を記録",
  "customer.import": "顧客を CSV で取り込み",
  "customer.line_refresh": "LINE のプロフィールを更新",
  "customer.line_bulk": "LINE を一斉送信",
  "subscription.start": "サブスクを開始",
  "subscription.suspend": "サブスクを停止（支払い未確認）",
  "subscription.resume": "サブスクを再開",
  "subscription.cancel": "サブスクを解約",
  "subscription.cancel_by_customer": "お客様がサブスクを解約",
  "message.sent": "連絡を送信済みにする",
  "message.skip": "連絡をスキップ",
  "message.reopen": "連絡を未送信に戻す",
  "message.email": "メールを送信",
  "message.line": "連絡を LINE で送信",
  "message.sms": "SMS を送信",
  // 経営
  "sale.create": "会計",
  "sale.update": "会計を修正",
  "sale.void": "会計を削除",
  "cash.add": "収入・支出を追加",
  "cash.delete": "収入・支出を削除",
  "report.close": "日報を締める",
  "promotion.create": "プロモーションを作成",
  "promotion.update": "プロモーションを変更",
  "promotion.active": "プロモーションの有効・停止を切り替え",
  "promotion.delete": "プロモーションを削除",
  "lp.create": "LP を作成",
  "lp.update": "LP の設定を変更",
  "lp.edit": "LP の内容を編集",
  "lp.image": "LP に写真を追加",
  "lp.ai_edit": "LP を AI で編集（案を作成）",
  "lp.checkpoint": "LP の保存点を作成",
  "lp.restore": "LP を以前の版に戻す（下書き）",
  "lp.publish": "LP を公開",
  "lp.unpublish": "LP を非公開にする",
  "lp.home": "LP のホーム指定を変更",
  "lp.delete": "LP を削除",
  "lp.settings": "LP の業種・予約ボタンの行き先を変更",
  "export.sales": "会計明細を CSV で書き出し",
  "export.daily": "日報を CSV で書き出し",
  "export.cash": "収入・支出を CSV で書き出し",
  "export.customers": "顧客を CSV で書き出し",
  "export.inventory": "在庫を CSV で書き出し",
  "export.audit": "監査ログを CSV で書き出し",
  // 在庫
  "inventory.create": "在庫品目を追加",
  "inventory.update": "在庫品目を変更",
  "inventory.active": "在庫品目の使用・停止を切り替え",
  "inventory.adjust": "在庫数を調整",
  "inventory.category_add": "在庫カテゴリを追加",
  "inventory.category_rename": "在庫カテゴリの名前を変更",
  "inventory.category_move": "在庫カテゴリの並びを変更",
  "inventory.category_delete": "在庫カテゴリを削除",
  "inventory.import": "在庫品目を CSV で取り込み",
  "supplier.import": "仕入先を CSV で取り込み",
  "purchase.read": "仕入伝票を読み取り",
  "purchase.save": "仕入伝票を保存",
  "purchase.update": "仕入伝票を修正",
  "purchase.delete": "仕入伝票を削除",
  "stocktake.start": "棚卸しを開始",
  "stocktake.count": "棚卸しで数を記録",
  "stocktake.remove": "棚卸しの記録を取り消し",
  "stocktake.close": "棚卸しを確定",
  "stocktake.delete": "棚卸しを削除",
  "supplier.create": "仕入先を追加",
  "supplier.update": "仕入先を変更",
  "supplier.active": "仕入先の使用・停止を切り替え",
  // 設定
  "settings.shop": "店舗情報・営業時間を変更",
  "settings.favicon": "アイコン（ファビコン）を変更",
  "settings.colors": "カテゴリの色を変更",
  "settings.booking": "Web 予約の設定を変更",
  "settings.line_login": "LINE ログインの設定を変更",
  "settings.line_login_clear": "LINE ログインの設定を削除",
  "settings.block_add": "予約不可の時間を追加",
  "settings.block_delete": "予約不可の時間を削除",
  "settings.messaging_token": "公式 LINE のアクセストークンを設定",
  "settings.messaging_token_clear": "公式 LINE のアクセストークンを削除",
  "settings.notice_mode": "LINE のお知らせの送り方を変更",
  "settings.questions": "事前アンケートを変更",
  "settings.questions_reset": "事前アンケートを初期状態に戻す",
  "settings.liff": "LIFF の設定を変更",
  "settings.chat_module": "チャット返信の機能を切り替え",
  "settings.checkin": "チェックインの設定を変更",
  "settings.consent": "同意書の設定を変更",
  "settings.sms": "SMS 連携の設定を変更",
  "settings.sms_feature": "SMS 送信の機能をオン・オフ",
  "settings.api_switches": "API のオン・オフを変更",
  "settings.lp_feature": "LP 作成の機能をオン・オフ",
  "settings.lp_redirect": "LP がオフの間の転送先を変更",
  // Instagram・Google 連携(LP 作成に含まれる)
  "social.connect": "Instagram・Google を接続",
  "social.disconnect": "Instagram・Google の接続を解除",
  "social.sync": "Instagram・Google の内容を取り込み",
  "social.settings": "Instagram・Google 連携の設定を変更",
  "social.app_settings": "Instagram・Google 連携の提供側の設定を変更",
  "social.location": "Google のお店を選択",
  "social.google_hours": "Google の営業時間・臨時休業を更新",
  "social.google_booking": "Google の予約ボタンの行き先を設定",
  "social.review_reply": "Google の口コミに返信",
  "social.review_reply_delete": "Google の口コミの返信を削除",
  "social.review_ai": "口コミの返信を AI で下書き",
  "settings.ai_credentials": "AI の接続先の認証情報を変更",
  "settings.ai_feature": "AI の接続先・モデルを変更",
  "settings.ai_test": "AI の接続を確認",
  "menu.create": "メニューを追加",
  "menu.update": "メニューを変更",
  "menu.reorder": "メニューの並びを変更",
  "menu.subscription_create": "サブスク版のメニューを作成",
  "menu.active": "メニューの使用・停止を切り替え",
  "menu.materials": "メニューの使用材料を変更",
  "staff.create": "スタッフを追加",
  "staff.update": "スタッフを変更",
  "staff.active": "スタッフの在籍・停止を切り替え",
  "staff.move": "スタッフの並びを変更",
  "permissions.update": "権限を変更",
  // システム
  "system.daily": "毎朝の自動処理（日報の締め・連絡の作成）",
};

export function actionLabel(action: string): string {
  return ACTION_LABELS[action] ?? action;
}

export type AuditActorKind = "owner" | "staff" | "customer" | "system";
export const AUDIT_ACTOR_KINDS: AuditActorKind[] = ["owner", "staff", "customer", "system"];
export const AUDIT_ACTOR_LABELS: Record<AuditActorKind, string> = { owner: "オーナー", staff: "スタッフ", customer: "お客様", system: "システム" };

export function actorKind(actor: string): AuditActorKind {
  if (actor.startsWith("customer:")) return "customer";
  if (actor === "owner" || actor === "staff" || actor === "system") return actor;
  return "system";
}

export function actorLabel(actor: string): string {
  const k = actorKind(actor);
  return k === "customer" ? `お客様（#${actor.slice("customer:".length)}）` : AUDIT_ACTOR_LABELS[k];
}

/** 秘密の値の項目名(差分や詳細に値を残さない) */
const SECRET_KEY = /secret|token|password/i;

// 改行コードの違い(フォームの CRLF と保存済みの LF)は変更として扱わない
const canon = (v: unknown) => JSON.stringify(v ?? null).replace(/\\r\\n/g, "\\n");
const same = (a: unknown, b: unknown) => canon(a) === canon(b);

/**
 * 変更前後で変わった項目だけを { 項目: [前, 後] } で返す。
 * omit に入れた項目と、名前に secret / token / password を含む項目は値を残さず "(変更あり)" にする
 */
export function diffFields(
  before: Record<string, unknown> | null | undefined,
  after: Record<string, unknown> | null | undefined,
  opts: { omit?: string[]; ignore?: string[] } = {},
): Record<string, [unknown, unknown]> {
  const out: Record<string, [unknown, unknown]> = {};
  const keys = new Set([...Object.keys(before ?? {}), ...Object.keys(after ?? {})]);
  for (const k of keys) {
    if (opts.ignore?.includes(k)) continue;
    const a = before?.[k];
    const b = after?.[k];
    if (same(a, b)) continue;
    out[k] = opts.omit?.includes(k) || SECRET_KEY.test(k) ? ["(変更前)", "(変更あり)"] : [a ?? null, b ?? null];
  }
  return out;
}

/** 変更前の値を、変更後と同じ項目だけに絞る(diffFields の前に使う) */
export function pickKeys(o: object | null | undefined, keys: string[]): Record<string, unknown> | null {
  if (!o) return null;
  const r = o as Record<string, unknown>;
  return Object.fromEntries(keys.map((k) => [k, r[k]]));
}

/** 監査ログの CSV 1 行分(管理画面の書き出し用) */
export function auditCsv(rows: { createdAt: string; category: string; actor: string; action: string; targetType: string; targetId: number | null; details: unknown }[]): string {
  const esc = (v: unknown) => {
    const s = v == null ? "" : typeof v === "string" ? v : JSON.stringify(v);
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const head = ["日時", "カテゴリ", "操作した人", "操作", "action", "対象", "対象ID", "詳細"];
  const lines = rows.map((r) =>
    [
      new Date(r.createdAt).toLocaleString("ja-JP", { timeZone: "Asia/Tokyo" }),
      AUDIT_CATEGORY_LABELS[effectiveCategory(r.action, r.category)],
      actorLabel(r.actor),
      actionLabel(r.action),
      r.action,
      r.targetType,
      r.targetId ?? "",
      r.details ?? "",
    ]
      .map(esc)
      .join(","),
  );
  return "﻿" + [head.join(","), ...lines].join("\r\n");
}

/** 対象の画面へのリンク(無ければ null) */
export function auditTargetHref(action: string, targetType: string, targetId: number | null): string | null {
  if (targetId == null) return null;
  switch (targetType) {
    case "reservation":
      return `/admin/reservations/${targetId}`;
    case "customer":
      return `/admin/customers/${targetId}`;
    case "inventory":
      return action.startsWith("inventory.category") ? "/admin/inventory/categories" : `/admin/inventory/${targetId}`;
    case "purchase":
      return `/admin/purchases/${targetId}`;
    case "stocktake":
      return `/admin/stocktake/${targetId}`;
    case "supplier":
      return `/admin/suppliers/${targetId}`;
    case "promotion":
      return `/admin/promotions/${targetId}`;
    case "lp":
      return action === "lp.delete" ? null : `/admin/lp/${targetId}`;
    case "menu":
      return "/admin/settings/menus";
    default:
      return null;
  }
}

/** 詳細の項目名(よく出るものだけ日本語に) */
export const AUDIT_FIELD_LABELS: Record<string, string> = {
  name: "名前",
  date: "日付",
  start: "開始",
  end: "終了",
  from: "変更前",
  to: "変更後",
  before: "変更前",
  after: "変更後",
  changes: "変更した項目",
  menus: "メニュー",
  menu: "メニュー",
  price: "料金",
  durationMin: "所要(分)",
  customerId: "顧客 ID",
  newCustomer: "新規のお客様",
  staffId: "担当 ID",
  channel: "経路",
  reason: "理由",
  note: "メモ",
  text: "文面",
  ok: "成功",
  error: "エラー",
  active: "使用中",
  count: "件数",
  rows: "件数",
  sales: "会計",
  days: "日数",
  entries: "件数",
  sent: "送信",
  targets: "送信先",
  total: "合計",
  created: "新規",
  updated: "更新",
  skipped: "スキップ",
  failures: "連続失敗回数",
  role: "ログインの種類",
  ip: "IP アドレス",
  userAgent: "端末(ブラウザ)",
  via: "ログイン方法",
  mode: "方法",
  delta: "増減",
  unit: "単位",
  status: "状態",
  kind: "種類",
  // 店舗設定
  shopName: "店名",
  shopPhone: "電話番号",
  shopAddress: "住所",
  invoiceNumber: "登録番号（インボイス）",
  receiptFooter: "レシートの一言",
  openMin: "開店（0時からの分）",
  closeMin: "閉店（0時からの分）",
  closedWeekdays: "定休日（0=日）",
  slotStepMin: "予約の刻み(分)",
  maxParallel: "同時施術の上限",
  defaultCycleDays: "再来店の目安(日)",
  // Web 予約・LINE
  enabled: "受け付ける",
  leadHours: "受付締切(時間前)",
  horizonDays: "受付期間(日先)",
  cancelHours: "キャンセル締切(時間前)",
  sameDayByPhone: "当日は電話で",
  intro: "予約ページの案内",
  policy: "注意事項",
  pendingNote: "承認待ちの備考",
  subscriptionCancelNotice: "サブスクのキャンセル時の文言",
  lineChannelId: "LINE ログインのチャネル ID",
  lineChannelSecret: "LINE ログインのチャネルシークレット",
  messagingToken: "公式 LINE のアクセストークン",
  lineBasicId: "公式 LINE のベーシック ID",
  lineBotName: "公式 LINE の名前",
  chatReply: "チャット返信の機能",
  noticeMode: "お知らせの送り方",
  lineChatUrl: "チャット画面の URL",
  requestNotice: "受付のお知らせを Push",
  liffId: "LIFF ID",
  env: "環境",
  productionUrl: "本番の URL",
  apiToken: "API トークン",
  monthlyLimit: "月の上限",
  autoBookingNotice: "予約の連絡を自動で SMS",
  autoReminder: "リマインドを自動で SMS",
  webhookSecret: "Webhook の URL",
  slug: "URL 名",
  title: "名前",
  metaTitle: "検索結果のタイトル",
  metaDescription: "検索結果の説明",
  home: "ホーム",
  offRedirect: "オフの間は転送する",
  offRedirectUrl: "転送先の URL",
  provider: "接続先",
  model: "モデル",
  feature: "機能",
  instruction: "指示",
  versionId: "版の番号",
  versionAt: "版の日時",
  account: "アカウント",
  locations: "お店の数",
  location: "お店",
  placeId: "Google マップの場所（Place ID）",
  reviewUrl: "口コミを書いてもらう URL", // 以前の設定の記録を読むため(この設定はなくした)
  staffInstagram: "スタッフの Instagram",
  instagramHandle: "お店の Instagram",
  changed: "変えた項目",
  gbpAutoSync: "毎朝 Google に反映",
  added: "取り込んだ数",
  uri: "行き先",
  stars: "星の数",
  reviewId: "口コミ ID",
  regularChanged: "営業時間の変更",
  specialAdd: "臨時休業を追加",
  specialRemove: "臨時休業を解除",
  label: "名前",
  questions: "事前アンケート",
  autoOpenKarte: "カルテを自動で開く",
  sound: "通知音",
  // メニュー・品目・顧客
  category: "カテゴリ",
  bookable: "Web 予約に出す",
  description: "説明",
  discountExempt: "割引対象外",
  cycleDays: "再来店(日)",
  steps: "工程",
  sortOrder: "表示順",
  subscribeUrl: "登録用 URL",
  cancelUrl: "解除用 URL",
  kana: "フリガナ",
  phone: "電話番号",
  email: "メール",
  birthday: "誕生日",
  source: "きっかけ",
  notes: "メモ",
  allowContact: "連絡してよい",
  cost: "原価",
  barcode: "バーコード",
  sku: "品番",
  reorderPoint: "発注点",
  supplierId: "仕入先 ID",
  categoryId: "カテゴリ ID",
  contactName: "担当者",
  address: "住所",
  terms: "支払条件",
  website: "Web サイト",
};

const short = (v: unknown): string => {
  if (v == null || v === "") return "—";
  if (typeof v === "boolean") return v ? "はい" : "いいえ";
  if (Array.isArray(v)) return v.every((x) => typeof x !== "object") ? v.join("、") : `${v.length}件`;
  if (typeof v === "object") return "…";
  const s = String(v);
  return s.length > 40 ? `${s.slice(0, 40)}…` : s;
};

/** 一覧の 1 行に出す要点(詳細から主な値を短く) */
export function auditSummary(details: unknown): string {
  if (!details || typeof details !== "object") return "";
  const d = details as Record<string, unknown>;
  const parts: string[] = [];
  if (d.name) parts.push(short(d.name));
  if (d.date) parts.push(`${short(d.date)}${d.start != null ? ` ${short(d.start)}` : ""}`);
  if (Array.isArray(d.menus)) parts.push(short(d.menus));
  if (d.from && d.to && typeof d.from !== "object") parts.push(`${short(d.from)}〜${short(d.to)}`);
  if (typeof d.from === "string" && typeof d.to === "string" && d.from === d.to) parts.pop();
  if (d.changes && typeof d.changes === "object") {
    const keys = Object.keys(d.changes as object);
    parts.push(keys.length ? `変更: ${keys.map((k) => AUDIT_FIELD_LABELS[k] ?? k).slice(0, 5).join("・")}${keys.length > 5 ? " ほか" : ""}` : "変更なし");
  }
  for (const k of ["created", "updated", "sent", "failures", "count", "rows", "sales", "days", "entries", "delta", "active", "ok", "via", "role", "ip", "reason", "error"]) {
    if (d[k] != null && d[k] !== "") parts.push(`${AUDIT_FIELD_LABELS[k] ?? k} ${short(d[k])}`);
  }
  if (d.before && d.after && typeof d.before !== "object") parts.push(`${short(d.before)} → ${short(d.after)}`);
  return parts.slice(0, 5).join(" ・ ");
}
