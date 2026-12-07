import { eq } from "drizzle-orm";
import { DEFAULT_QUESTIONS, normalizeQuestions, type Question } from "@/lib/domain/booking-form";
import { DEFAULT_CONSENT_TYPES, normalizeConsentTypes, type ConsentSettings } from "@/lib/domain/consent";
import { normalizeCheckinSettings, type CheckinSettings } from "@/lib/domain/checkin";
import { db } from "@/db/client";
import { settings } from "@/db/schema";
import { normalizePermissions, type PermissionSettings } from "@/lib/domain/permissions";
import { normalizeApiSwitches, type ApiSwitchKey, type ApiSwitches } from "@/lib/domain/api-switches";
import { INITIAL_GUARD, type GuardState } from "@/lib/domain/login-guard";
import { type CategoryColors, DEFAULT_CATEGORY_COLORS, normalizeCategoryColors } from "@/lib/labels";

export type ShopSettings = {
  shopName: string;
  shopPhone: string;
  shopAddress: string; // レシート・領収書に出す住所(任意)
  invoiceNumber: string; // 適格請求書発行事業者の登録番号 T+13 桁(任意)
  receiptFooter: string; // レシートの最後の一言
  openMin: number; // 開店(0時からの分)
  closeMin: number; // 閉店
  closedWeekdays: number[]; // 0=日 ... 6=土
  slotStepMin: number; // 予約時刻の刻み
  maxParallel: number; // 同時に施術できる人数(放置時間中の並行作業)
  defaultCycleDays: number; // メニューにサイクル未設定時の再来店目安
  categoryColors: CategoryColors; // タイムラインの予約ブロックの色(先頭メニューのカテゴリで決まる)
  templates: {
    reminder: string;
    thanks: string;
    revisit: string;
    birthday: string;
    bookingConfirmed: string; // Web 予約の確定(LINE で自動送信)
    bookingDeclined: string; // Web 予約のお断り(LINE で自動送信)
    bookingProposed: string; // Web 予約に別の日時を提案(LINE で自動送信)
    bookingRequested: string; // Web 予約のリクエスト受付(LINE で自動送信。チャットの会話を始めるため)
  };
};

export const DEFAULT_SETTINGS: ShopSettings = {
  shopName: "", // 店舗名。未設定なら管理画面は「サイト管理」とだけ出し、公開ページには店名を出さない
  shopPhone: "",
  shopAddress: "",
  invoiceNumber: "",
  receiptFooter: "またのご来店をお待ちしております。",
  openMin: 10 * 60,
  closeMin: 19 * 60,
  closedWeekdays: [], // 設定画面で指定
  slotStepMin: 15,
  maxParallel: 2,
  defaultCycleDays: 60,
  categoryColors: DEFAULT_CATEGORY_COLORS,
  templates: {
    reminder:
      "{name}様\n{shop}です。明日{date} {time}〜のご予約（{menu}）をお待ちしております。\nご変更・キャンセルの際はお電話ください。{shopPhone}",
    thanks:
      "{name}様\n昨日は{shop}にご来店いただきありがとうございました。\n仕上がりで気になる点があればお気軽にご連絡ください。",
    revisit:
      "{name}様\n{shop}です。前回のご来店（{lastMenu}）から{days}日ほど経ちました。\nそろそろメンテナンスの時期かと思います。ご都合のよい日時をお知らせください。",
    birthday:
      "{name}様\nお誕生月おめでとうございます！{shop}より心ばかりのサービスをご用意しております。今月のご来店時にお声がけください。",
    bookingConfirmed:
      "{name}様\n{shop}です。ご予約が確定しました。\n\n日時: {date} {time}〜\nメニュー: {menu}\n\nご来店をお待ちしております。",
    bookingDeclined:
      "{name}様\n{shop}です。申し訳ありません、{date} {time}〜のご予約はお受けできませんでした。\n{reason}\n\nお手数ですが、別の日時でご予約いただけますと幸いです。",
    bookingProposed:
      "{name}様\n{shop}です。ご希望の {origDate} {origTime}〜 はあいにく空きがなく、代わりに次の日時はいかがでしょうか。\n\n{date} {time}〜\nメニュー: {menu}\n{reason}\n\nマイページで「この日時で予約する」を押すと確定します。\n{url}",
    bookingRequested:
      "{name}様\n{shop}です。予約リクエストを受け付けました。\n\n日時: {date} {time}〜\nメニュー: {menu}\n\nサロンで確認後、確定のご連絡をこのトークでお送りします。",
  },
};

const KEY = "shop";

export async function getSettings(): Promise<ShopSettings> {
  const row = await db.query.settings.findFirst({ where: eq(settings.key, KEY) });
  const saved = (row?.value ?? {}) as Partial<ShopSettings>;
  return {
    ...DEFAULT_SETTINGS,
    ...saved,
    categoryColors: normalizeCategoryColors(saved.categoryColors),
    templates: { ...DEFAULT_SETTINGS.templates, ...(saved.templates ?? {}) },
  };
}

export async function saveSettings(value: ShopSettings): Promise<void> {
  await db
    .insert(settings)
    .values({ key: KEY, value })
    .onConflictDoUpdate({ target: settings.key, set: { value } });
}

// ---- ログイン失敗の記録(総当たり対策) ----
const LOGIN_GUARD_KEY = "login_guard";

export async function getLoginGuard(): Promise<GuardState> {
  const row = await db.query.settings.findFirst({ where: eq(settings.key, LOGIN_GUARD_KEY) });
  return (row?.value as GuardState | undefined) ?? INITIAL_GUARD;
}

export async function saveLoginGuard(value: GuardState): Promise<void> {
  await db
    .insert(settings)
    .values({ key: LOGIN_GUARD_KEY, value })
    .onConflictDoUpdate({ target: settings.key, set: { value } });
}

// ---- Web 予約(お客様向け)と LINE ログイン ----
// LINE の値は環境変数ではなく DB(設定画面)に保存する(オーナーの要望)

export type BookingSettings = {
  enabled: boolean; // Web 予約を受け付ける
  leadHours: number; // 何時間前まで受け付けるか
  horizonDays: number; // 何日先まで受け付けるか
  cancelHours: number; // お客様がキャンセルできるのは何時間前まで
  sameDayByPhone: boolean; // 当日のご予約は Web で受け付けず、空き時間を見せたうえで電話で確認する
  intro: string; // 予約ページの冒頭の案内
  policy: string; // 注意事項・キャンセルポリシー(送信前に同意してもらう)
  pendingNote: string; // 承認待ちの間、お客様のマイページに出す備考
  lineChannelId: string | null; // LINE ログインのチャネル ID
  lineChannelSecret: string | null;
  // 公式アカウント(Messaging API)のチャネルアクセストークン。予約の確定・連絡を LINE で送る
  messagingToken: string | null;
  lineBasicId: string | null; // 公式アカウントのベーシック ID(@xxxx)。トークン保存時に取得
  lineBotName: string | null; // 公式アカウント名
  // 公式 LINE の「チャット」で手動返信する機能を使う(文面コピー → チャットを開く → 返信済みにする、など)。既定はオフ
  chatReply: boolean;
  // お知らせの送り方。push = Messaging API で自動送信(既定) / manual = 文面を作って管理画面の「チャット」で返信(chatReply がオンのときだけ)
  noticeMode: "manual" | "push";
  lineChatUrl: string | null; // 管理画面のチャット画面 URL(自動で開けないときにオーナーが上書き)
  // 予約リクエスト時に受付のお知らせを Push する(チャットの会話を店側から始める。1 件 1 通)。LINE 内(LIFF)からの予約ではお客様側から送るので使わない
  requestNotice: boolean;
  liffId: string | null; // LINE 内で予約ページを開く LIFF アプリの ID(LINE ログインチャネルに作る)
  questions: Question[]; // 予約フォームの事前アンケート(カウンセリングシート)
  subscriptionCancelNotice: string; // マイページでサブスクをキャンセルするときに出す文言
};

export const DEFAULT_BOOKING: BookingSettings = {
  enabled: false,
  leadHours: 3,
  horizonDays: 60,
  cancelHours: 24,
  sameDayByPhone: true,
  intro: "ご希望のメニューと日時を選んで、予約リクエストをお送りください。サロンで確認後、予約が確定します。",
  pendingNote:
    "・予約はまだ確定ではありません。\n再度ご予約確定、又は変更依頼のご連絡をさせて頂きます。返信があるまでもう暫くお待ちください\n・施術時間、金額はあくまで目安です。髪の状態、長さ等によって変動する場合があります。",
  policy:
    "・ご予約はサロンが確認した時点で確定となります。\n・遅れる場合やご変更はお早めにご連絡ください。\n・当日のキャンセル・無断キャンセルはご遠慮ください。",
  lineChannelId: null,
  lineChannelSecret: null,
  messagingToken: null,
  lineBasicId: null,
  lineBotName: null,
  chatReply: false,
  noticeMode: "push",
  lineChatUrl: null,
  requestNotice: false,
  liffId: null,
  questions: DEFAULT_QUESTIONS,
  subscriptionCancelNotice:
    "サブスクのキャンセルによる払い戻しはありません。お支払い日から30日間は引き続きご利用いただけます。返金はございませんのでご了承ください。",
};

const BOOKING_KEY = "booking";

export async function getBookingSettings(): Promise<BookingSettings> {
  const row = await db.query.settings.findFirst({ where: eq(settings.key, BOOKING_KEY) });
  const saved = (row?.value ?? {}) as Partial<BookingSettings>;
  const merged = { ...DEFAULT_BOOKING, ...saved, questions: saved.questions ? normalizeQuestions(saved.questions) : DEFAULT_QUESTIONS };
  // チャット返信の機能がオフなら、お知らせは必ず Push(以前 manual で保存していても)
  if (!merged.chatReply) merged.noticeMode = "push";
  return merged;
}

export async function saveBookingSettings(value: BookingSettings): Promise<void> {
  await db
    .insert(settings)
    .values({ key: BOOKING_KEY, value })
    .onConflictDoUpdate({ target: settings.key, set: { value } });
}

// ---- 同意書(カラーなど施術前の同意) ----
const CONSENT_KEY = "consent";

export async function getConsentSettings(): Promise<ConsentSettings> {
  const row = await db.query.settings.findFirst({ where: eq(settings.key, CONSENT_KEY) });
  const saved = (row?.value ?? {}) as Partial<ConsentSettings>;
  return { types: saved.types ? normalizeConsentTypes(saved.types) : DEFAULT_CONSENT_TYPES };
}

export async function saveConsentSettings(value: ConsentSettings): Promise<void> {
  await db
    .insert(settings)
    .values({ key: CONSENT_KEY, value })
    .onConflictDoUpdate({ target: settings.key, set: { value } });
}

// ---- チェックイン(NFC / QR の来店受付)。機能ごとオン・オフできる ----
const CHECKIN_KEY = "checkin";

export async function getCheckinSettings(): Promise<CheckinSettings> {
  const row = await db.query.settings.findFirst({ where: eq(settings.key, CHECKIN_KEY) });
  return normalizeCheckinSettings(row?.value);
}

export async function saveCheckinSettings(value: CheckinSettings): Promise<void> {
  await db
    .insert(settings)
    .values({ key: CHECKIN_KEY, value })
    .onConflictDoUpdate({ target: settings.key, set: { value } });
}

// ---- 権限(スタッフに許可する操作。Godmode は常にすべてできる) ----
const PERMISSIONS_KEY = "permissions";

export async function getPermissionSettings(): Promise<PermissionSettings> {
  const row = await db.query.settings.findFirst({ where: eq(settings.key, PERMISSIONS_KEY) });
  return normalizePermissions(row?.value);
}

export async function savePermissionSettings(value: PermissionSettings): Promise<void> {
  await db
    .insert(settings)
    .values({ key: PERMISSIONS_KEY, value })
    .onConflictDoUpdate({ target: settings.key, set: { value } });
}

// ---- SMS(SMSLINK の API 版 CPaaS NOW)。値は DB に保存(LINE と同じく環境変数は使わない) ----
const SMS_KEY = "sms";

export const SMS_SANDBOX_URL = "https://sandbox.cpaasnow.com";

export type SmsSettings = {
  enabled: boolean; // SMS 機能そのもののオン・オフ(Godmode だけが切り替える)
  env: "sandbox" | "production"; // 開発環境(本物は送られない) / 本番
  productionUrl: string | null; // 契約時に案内される本番の URL(例: https://xxx.cpaasnow.com)
  apiToken: string | null; // 管理画面の「設定」に出る API トークン
  webhookSecret: string | null; // 配信結果の Webhook の URL に入れる推測できない値
  monthlyLimit: number | null; // 月の上限(通数)。超えたら送らない
  autoBookingNotice: boolean; // LINE 未連携のお客様に、予約の確定・お断り・日時提案を SMS で自動送信
  autoReminder: boolean; // LINE 未連携のお客様に、前日のリマインドを毎朝 SMS で自動送信
};

export const DEFAULT_SMS: SmsSettings = {
  enabled: false,
  env: "sandbox",
  productionUrl: null,
  apiToken: null,
  webhookSecret: null,
  monthlyLimit: null,
  autoBookingNotice: false,
  autoReminder: false,
};

export async function getSmsSettings(): Promise<SmsSettings> {
  const row = await db.query.settings.findFirst({ where: eq(settings.key, SMS_KEY) });
  const saved = (row?.value ?? {}) as Partial<SmsSettings>;
  return { ...DEFAULT_SMS, ...saved, env: saved.env === "production" ? "production" : "sandbox" };
}

export async function saveSmsSettings(value: SmsSettings): Promise<void> {
  await db
    .insert(settings)
    .values({ key: SMS_KEY, value })
    .onConflictDoUpdate({ target: settings.key, set: { value } });
}

/** SMS を送るための接続先とトークン。機能がオフ・未設定なら null */
export function smsEndpoint(s: SmsSettings): { baseUrl: string; token: string } | null {
  if (!s.enabled || !s.apiToken) return null;
  const baseUrl = s.env === "production" ? s.productionUrl : SMS_SANDBOX_URL;
  if (!baseUrl) return null;
  return { baseUrl: baseUrl.replace(/\/+$/, ""), token: s.apiToken };
}

// ---- サイトのアイコン(ファビコン) ----
// 画像はブラウザで 192×192 の PNG にしてから保存する。毎ページの metadata は軽い版(更新時刻)だけを読む
const FAVICON_KEY = "favicon";
const FAVICON_VERSION_KEY = "favicon_version";

export type FaviconData = { data: string; updatedAt: string };

export async function getFavicon(): Promise<FaviconData | null> {
  const row = await db.query.settings.findFirst({ where: eq(settings.key, FAVICON_KEY) });
  const v = row?.value as Partial<FaviconData> | null | undefined;
  return v?.data && v.updatedAt ? { data: v.data, updatedAt: v.updatedAt } : null;
}

/** 今のアイコンの版(更新時刻)。未設定なら null */
export async function getFaviconVersion(): Promise<string | null> {
  const row = await db.query.settings.findFirst({ where: eq(settings.key, FAVICON_VERSION_KEY) });
  return typeof row?.value === "string" ? row.value : null;
}

/** アイコンを保存する(null で既定に戻す) */
export async function saveFavicon(value: FaviconData | null): Promise<void> {
  if (!value) {
    await db.delete(settings).where(eq(settings.key, FAVICON_KEY));
    await db.delete(settings).where(eq(settings.key, FAVICON_VERSION_KEY));
    return;
  }
  for (const [key, v] of [
    [FAVICON_KEY, value],
    [FAVICON_VERSION_KEY, value.updatedAt],
  ] as const)
    await db.insert(settings).values({ key, value: v }).onConflictDoUpdate({ target: settings.key, set: { value: v } });
}

// ---- API のオン・オフ(サロン時代から残している API。既定はすべてオフ。src/lib/domain/api-switches.ts) ----
const API_SWITCHES_KEY = "api_switches";

export async function getApiSwitches(): Promise<ApiSwitches> {
  const row = await db.query.settings.findFirst({ where: eq(settings.key, API_SWITCHES_KEY) });
  return normalizeApiSwitches(row?.value);
}

export async function saveApiSwitches(value: ApiSwitches): Promise<void> {
  await db
    .insert(settings)
    .values({ key: API_SWITCHES_KEY, value })
    .onConflictDoUpdate({ target: settings.key, set: { value } });
}

/** その API がオンか(オフの API はルートで 404 を返す) */
export async function isApiEnabled(key: ApiSwitchKey): Promise<boolean> {
  return (await getApiSwitches())[key];
}
