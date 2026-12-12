// Instagram・Google 連携(LP 作成に含まれる機能)の純関数。DB・外部 API には触らない。
//   - Google マップ: 地図の埋め込み・経路の案内
//   - 予約の経路: /book?from=<経路> で来た予約に、どこから来たかを記録する
//   - Google ビジネスプロフィール: 営業時間・臨時休業の形の変換、口コミの星、実績の項目
//   - Instagram: アカウント名の正規化

// ---- 設定 ----

export type SocialSettings = {
  placeId: string | null; // Google マップ上の店(Place ID。Google の規約で保存してよいのはこの ID だけ)
  instagramHandle: string | null; // お店の Instagram のアカウント名(接続しなくても、リンク・ボタンに使える)
  staffInstagram: Record<string, string>; // スタッフ ID → Instagram のアカウント名(@ なし)
  gbpAutoSync: boolean; // 毎朝、営業時間・臨時休業を Google に反映する
};

export const DEFAULT_SOCIAL_SETTINGS: SocialSettings = { placeId: null, instagramHandle: null, staffInstagram: {}, gbpAutoSync: false };

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

/** Place ID の形(英数字と - _。Google の ID は 27 文字前後だが、長いものもある) */
export const isPlaceId = (v: unknown): v is string => typeof v === "string" && /^[A-Za-z0-9_-]{10,300}$/.test(v);

/** Instagram のアカウント名。@・URL の形も受け付け、使える文字(英数字 . _ 30 文字まで)でなければ null */
export function normalizeInstagramHandle(v: unknown): string | null {
  if (typeof v !== "string") return null;
  let s = v.trim();
  const m = /^(?:https?:\/\/)?(?:www\.)?instagram\.com\/([^/?#]+)/i.exec(s);
  if (m) s = m[1];
  s = s.replace(/^@/, "").toLowerCase();
  return /^[a-z0-9._]{1,30}$/.test(s) && !s.startsWith(".") && !s.endsWith(".") ? s : null;
}

export const instagramProfileUrl = (handle: string) => `https://www.instagram.com/${encodeURIComponent(handle)}/`;

export function normalizeSocialSettings(v: unknown): SocialSettings {
  const o = obj(v);
  const staff: Record<string, string> = {};
  for (const [k, h] of Object.entries(obj(o.staffInstagram))) {
    const handle = normalizeInstagramHandle(h);
    if (/^\d+$/.test(k) && handle) staff[k] = handle;
  }
  return {
    placeId: isPlaceId(o.placeId) ? o.placeId : null,
    instagramHandle: normalizeInstagramHandle(o.instagramHandle),
    staffInstagram: staff,
    gbpAutoSync: o.gbpAutoSync === true,
  };
}

// ---- 提供側の設定(アプリの ID・シークレット・API キー) ----
// Godmode(提供側)が画面で入れる。画面で入れていなければ環境変数を使う

export const SOCIAL_APP_FIELDS = {
  // Instagram は「Instagram API(統合ログイン)」= Facebook ログイン for Business を使う(新しいアプリでは Instagram ログインの API は使えない)
  metaAppId: { label: "Meta アプリ ID", env: "META_APP_ID", secret: false, re: /^\d{5,30}$/, format: "数字" },
  metaAppSecret: { label: "Meta アプリシークレット", env: "META_APP_SECRET", secret: true, re: /^[A-Fa-f0-9]{16,64}$/, format: "英数字（0-9・a-f）" },
  metaConfigId: { label: "設定 ID（config_id）", env: "META_LOGIN_CONFIG_ID", secret: false, re: /^\d{5,30}$/, format: "数字" },
  googleClientId: { label: "OAuth クライアント ID", env: "GOOGLE_OAUTH_CLIENT_ID", secret: false, re: /^[\w.-]{1,150}\.apps\.googleusercontent\.com$/, format: "….apps.googleusercontent.com" },
  googleClientSecret: { label: "OAuth クライアントシークレット", env: "GOOGLE_OAUTH_CLIENT_SECRET", secret: true, re: /^[\w-]{10,100}$/, format: "英数字と - _ の 10 文字以上" },
  mapsEmbedKey: { label: "地図の埋め込み用 API キー", env: "GOOGLE_MAPS_EMBED_KEY", secret: false, re: /^[\w-]{20,100}$/, format: "英数字と - _ の 20 文字以上" },
  placesApiKey: { label: "お店の検索用 API キー", env: "GOOGLE_PLACES_API_KEY", secret: true, re: /^[\w-]{20,100}$/, format: "英数字と - _ の 20 文字以上" },
} as const;

export type SocialAppKey = keyof typeof SOCIAL_APP_FIELDS;
export const SOCIAL_APP_KEYS = Object.keys(SOCIAL_APP_FIELDS) as SocialAppKey[];
/** 画面で保存した値(入れていない項目は null) */
export type SocialApps = Record<SocialAppKey, string | null>;
export type AppValueSource = "screen" | "env" | null;
/** 実際に使う値と、その出どころ(画面 > 環境変数) */
export type ResolvedSocialApps = Record<SocialAppKey, { value: string | null; source: AppValueSource }>;

export function socialAppError(key: SocialAppKey, v: string): string | null {
  const f = SOCIAL_APP_FIELDS[key];
  return f.re.test(v) ? null : `${f.label}の形が正しくありません（${f.format}）`;
}

export function normalizeSocialApps(v: unknown): SocialApps {
  const o = obj(v);
  return Object.fromEntries(SOCIAL_APP_KEYS.map((k) => [k, typeof o[k] === "string" && !socialAppError(k, o[k] as string) ? (o[k] as string) : null])) as SocialApps;
}

export function resolveSocialApps(saved: SocialApps, env: Record<string, string | undefined>): ResolvedSocialApps {
  return Object.fromEntries(
    SOCIAL_APP_KEYS.map((k) => {
      const e = env[SOCIAL_APP_FIELDS[k].env]?.trim() || null;
      return [k, saved[k] ? { value: saved[k], source: "screen" } : e ? { value: e, source: "env" } : { value: null, source: null }];
    }),
  ) as ResolvedSocialApps;
}

/** 画面に出すときの伏せ字(末尾 4 文字だけ) */
export const maskSecret = (v: string | null) => (v ? `…${v.slice(-4)}` : null);

// ---- Google マップ ----

type Place = { placeId: string | null; name: string; address: string };

/** 地図に出す場所の検索語(Place ID があればそれ、なければ店名と住所) */
function placeQuery(p: Place): string | null {
  if (p.placeId) return `place_id:${p.placeId}`;
  const q = [p.name, p.address].map((x) => x.trim()).filter(Boolean).join(" ");
  return p.address.trim() ? q : null;
}

/** Maps Embed API(無料・回数無制限)の地図の URL。キーか場所が無ければ null */
export function mapsEmbedUrl(key: string | null | undefined, p: Place): string | null {
  const q = placeQuery(p);
  if (!key || !q) return null;
  return `https://www.google.com/maps/embed/v1/place?${new URLSearchParams({ key, q, language: "ja", region: "JP" })}`;
}

/** Google マップでお店を開くリンク(Maps URLs。キー不要。口コミの一覧もここから見られる) */
export function googleMapsPlaceUrl(p: Place): string | null {
  if (!p.placeId && !p.address.trim()) return null;
  const q = new URLSearchParams({ api: "1", query: [p.name, p.address].map((x) => x.trim()).filter(Boolean).join(" ") || p.name });
  if (p.placeId) q.set("query_place_id", p.placeId);
  return `https://www.google.com/maps/search/?${q}`;
}

/** Google マップで経路を調べるリンク(Maps URLs。キー不要) */
export function directionsUrl(p: Place): string | null {
  const dest = [p.name, p.address].map((x) => x.trim()).filter(Boolean).join(" ");
  if (!p.address.trim() && !p.placeId) return null;
  const q = new URLSearchParams({ api: "1", destination: dest || p.name });
  if (p.placeId) q.set("destination_place_id", p.placeId);
  return `https://www.google.com/maps/dir/?${q}`;
}

// ---- 予約の経路 ----

export const BOOKING_SOURCES = [
  { key: "instagram", label: "Instagram", customerSource: "Instagram", where: "Instagram のプロフィールのリンク・ストーリーズのリンク" },
  { key: "google", label: "Google", customerSource: "Google 検索・マップ", where: "Google のお店のページの「予約」ボタン（ビジネスプロフィールを接続すると自動で設定できます）" },
  { key: "lp", label: "ホームページ（LP）", customerSource: "ホームページ", where: "LP の予約ボタン（自動で付きます）" },
  { key: "line", label: "LINE", customerSource: "LINE", where: "LINE 公式アカウントのリッチメニュー・あいさつメッセージ" },
  { key: "qr", label: "店頭・チラシ", customerSource: "店頭・チラシ", where: "店頭の POP やチラシの QR コード" },
] as const;

export type BookingSource = (typeof BOOKING_SOURCES)[number]["key"];

export const BOOKING_SOURCE_COOKIE = "book_from";
/** 経路を覚えておく日数(リンクから来て、何日以内に予約したらその経路にするか) */
export const BOOKING_SOURCE_DAYS = 7;

export const parseBookingSource = (v: unknown): BookingSource | null => (BOOKING_SOURCES.some((s) => s.key === v) ? (v as BookingSource) : null);
export const bookingSourceLabel = (k: string) => BOOKING_SOURCES.find((s) => s.key === k)?.label ?? k;

/** 経路つきの予約ページの URL */
export function bookingLink(origin: string, source: BookingSource): string {
  return `${origin.replace(/\/+$/, "")}/book?from=${source}`;
}

/** 予約ページの URL に経路を付ける(LP の予約ボタン用。すでに from があれば変えない) */
export function withBookingSource(url: string, source: BookingSource): string {
  if (!url) return url;
  if (/[?&]from=/.test(url)) return url;
  return `${url}${url.includes("?") ? "&" : "?"}from=${source}`;
}

export type SourceRow = { source: string; label: string; bookings: number; visited: number; sales: number };

/** 経路ごとの集計を、決まった順番(経路の一覧の順 → 経路なし)にそろえる。0 件の経路も出す */
export function sourceTable(rows: { source: string | null; bookings: number; visited: number; sales: number }[]): SourceRow[] {
  const by = new Map(rows.map((r) => [r.source ?? "", r]));
  const out: SourceRow[] = BOOKING_SOURCES.map((s) => ({ source: s.key, label: s.label, bookings: 0, visited: 0, sales: 0, ...pick(by.get(s.key)) }));
  out.push({ source: "", label: "リンクを使わない Web 予約", bookings: 0, visited: 0, sales: 0, ...pick(by.get("")) });
  return out;
}
const pick = (r?: { bookings: number; visited: number; sales: number }) => (r ? { bookings: r.bookings, visited: r.visited, sales: r.sales } : {});

// ---- Google ビジネスプロフィール: 営業時間 ----

export const GOOGLE_DAYS = ["SUNDAY", "MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY"] as const;
const DAY_JA = ["日", "月", "火", "水", "木", "金", "土"];

export type GTime = { hours?: number; minutes?: number };
export type GPeriod = { openDay: string; openTime?: GTime; closeDay: string; closeTime?: GTime };
export type GDate = { year: number; month: number; day: number };
export type GSpecialPeriod = { startDate: GDate; endDate?: GDate; closed?: boolean; openTime?: GTime; closeTime?: GTime };

const toTime = (min: number): GTime => ({ hours: Math.floor(min / 60), minutes: min % 60 });
const fromTime = (t?: GTime) => (t?.hours ?? 0) * 60 + (t?.minutes ?? 0);
const hm = (min: number) => `${Math.floor(min / 60)}:${String(min % 60).padStart(2, "0")}`;

type ShopHours = { openMin: number; closeMin: number; closedWeekdays: number[] };

/** 店の営業時間 → Google の regularHours(定休日の曜日は入れない) */
export function toGoogleRegularHours(shop: ShopHours): { periods: GPeriod[] } {
  const periods: GPeriod[] = [];
  for (let d = 0; d < 7; d++) {
    if (shop.closedWeekdays.includes(d)) continue;
    periods.push({ openDay: GOOGLE_DAYS[d], openTime: toTime(shop.openMin), closeDay: GOOGLE_DAYS[d], closeTime: toTime(shop.closeMin) });
  }
  return { periods };
}

/** 曜日ごとの営業時間の文字(例: 月 → "10:00〜19:00"、定休日 → "休み") */
export function describeRegularHours(periods: GPeriod[] | undefined): string[] {
  return GOOGLE_DAYS.map((day) => {
    const ps = (periods ?? []).filter((p) => p.openDay === day).sort((a, b) => fromTime(a.openTime) - fromTime(b.openTime));
    return ps.length ? ps.map((p) => `${hm(fromTime(p.openTime))}〜${hm(fromTime(p.closeTime))}`).join("・") : "休み";
  });
}

export type HoursDiffRow = { day: string; google: string; ours: string; changed: boolean };

/** Google にいま載っている営業時間と、この管理画面の営業時間の比べ(曜日ごと) */
export function regularHoursDiff(google: GPeriod[] | undefined, shop: ShopHours): HoursDiffRow[] {
  const g = describeRegularHours(google);
  const o = describeRegularHours(toGoogleRegularHours(shop).periods);
  return DAY_JA.map((day, i) => ({ day, google: google ? g[i] : "未設定", ours: o[i], changed: !google || g[i] !== o[i] }));
}

const gdate = (iso: string): GDate => {
  const [y, m, d] = iso.split("-").map(Number);
  return { year: y, month: m, day: d };
};
const isoOf = (d: GDate) => `${d.year}-${String(d.month).padStart(2, "0")}-${String(d.day).padStart(2, "0")}`;

/** 臨時休業を Google に載せる期間(今日から何日先まで) */
export const SPECIAL_HOURS_DAYS = 90;

/**
 * 臨時休業(予約表の「終日の予約不可」)を Google の specialHours にする。
 * 今日〜90 日先の分はこの管理画面に合わせ(Google だけにある休みは外す)、それ以外の期間の Google の設定はそのまま残す
 */
export function mergeSpecialHours(google: GSpecialPeriod[] | undefined, closedDates: string[], from: string, to: string): GSpecialPeriod[] {
  const outside = (google ?? []).filter((p) => {
    const d = isoOf(p.startDate);
    return d < from || d > to;
  });
  const ours = [...new Set(closedDates)].filter((d) => d >= from && d <= to).sort().map((d) => ({ startDate: gdate(d), closed: true }));
  return [...outside, ...ours].sort((a, b) => isoOf(a.startDate).localeCompare(isoOf(b.startDate)));
}

export type SpecialDiff = { add: string[]; remove: string[] };

/** 臨時休業の変わる日(add = Google に休みとして載せる日、remove = Google から外す日) */
export function specialHoursDiff(google: GSpecialPeriod[] | undefined, closedDates: string[], from: string, to: string): SpecialDiff {
  const inWindow = (d: string) => d >= from && d <= to;
  const g = new Set((google ?? []).map((p) => isoOf(p.startDate)).filter(inWindow));
  const o = new Set(closedDates.filter(inWindow));
  return { add: [...o].filter((d) => !g.has(d)).sort(), remove: [...g].filter((d) => !o.has(d)).sort() };
}

/** 予約表の「終日の予約不可」= 開店から閉店まで全部ふさぐ枠のある日(定休日は除く) */
export function closedDatesFromBlocks(blocks: { date: string; startMin: number; endMin: number }[], shop: ShopHours): string[] {
  const out = new Set<string>();
  for (const b of blocks) {
    const wd = new Date(`${b.date}T00:00:00Z`).getUTCDay();
    if (shop.closedWeekdays.includes(wd)) continue;
    if (b.startMin <= shop.openMin && b.endMin >= shop.closeMin) out.add(b.date);
  }
  return [...out].sort();
}

// ---- Google ビジネスプロフィール: 口コミ・実績 ----

const STARS: Record<string, number> = { ONE: 1, TWO: 2, THREE: 3, FOUR: 4, FIVE: 5 };
export const starNumber = (v: unknown): number => (typeof v === "string" ? (STARS[v] ?? 0) : 0);

// ---- 口コミの保存期間(Google の規約: 保存は 30 日以内) ----

/** 取り込んだ口コミを保存しておく日数。fetched_at(最後に Google から取り込めた日時)からの日数で決める */
export const REVIEW_KEEP_DAYS = 30;

/**
 * 保存期間の境目の日時(ISO)。fetched_at がこれより前の口コミは、消す・使わない。ちょうどこの日時のものは残す。
 * now は引数で渡す(テストで時間を待たない)
 */
export function reviewCutoff(now: Date): string {
  return new Date(now.getTime() - REVIEW_KEEP_DAYS * 86_400_000).toISOString();
}

/**
 * 連携の「平均・件数」(Google が返した値を、そのまま連携の meta に保存してある)を公開ページへ渡してよいか。
 * 最後に取り込めた日時(last_sync_at)が 30 日より前なら、古い値なので渡さない。一度も取り込んでいない(null)ときは、ここでは「渡してよい」(使える値かどうかは reviewMetaUsable で決める)
 */
export function reviewStatsFresh(lastSyncAt: string | null | undefined, now: Date): boolean {
  if (!lastSyncAt) return true;
  const t = Date.parse(lastSyncAt);
  return !Number.isNaN(t) && t >= Date.parse(reviewCutoff(now));
}

/**
 * 連携の meta に残っている Google 全体の平均・件数を使ってよいか。最後に取り込めた日時があり、かつ 30 日以内のときだけ。
 * 空(一度も取り込めていない)でも meta に値が入ることがある(1 ページ目を読んだ時点で meta を書き、取り込み全体が失敗した場合)ので、空のときは使わない
 */
export function reviewMetaUsable(lastSyncAt: string | null | undefined, now: Date): boolean {
  return Boolean(lastSyncAt) && reviewStatsFresh(lastSyncAt, now);
}

/** 口コミの返信の上限(Google の上限は 4096 バイト。日本語で余裕を持たせた文字数) */
export const REVIEW_REPLY_MAX = 1300;

export const GOOGLE_METRICS = [
  { key: "BUSINESS_IMPRESSIONS_MOBILE_SEARCH", group: "views" },
  { key: "BUSINESS_IMPRESSIONS_DESKTOP_SEARCH", group: "views" },
  { key: "BUSINESS_IMPRESSIONS_MOBILE_MAPS", group: "views" },
  { key: "BUSINESS_IMPRESSIONS_DESKTOP_MAPS", group: "views" },
  { key: "CALL_CLICKS", group: "calls" },
  { key: "BUSINESS_DIRECTION_REQUESTS", group: "directions" },
  { key: "WEBSITE_CLICKS", group: "website" },
] as const;

export type MetricGroup = (typeof GOOGLE_METRICS)[number]["group"];
export const METRIC_GROUP_LABELS: Record<MetricGroup, string> = {
  views: "検索・マップでの表示",
  calls: "電話のタップ",
  directions: "経路の検索",
  website: "Web サイトへのクリック",
};

export type MonthlyMetrics = { month: string; values: Record<MetricGroup, number> };

/** Performance API の日ごとの値 → 月ごとの合計(months = 古い順の "YYYY-MM") */
export function monthlyMetrics(
  series: { dailyMetric?: string; timeSeries?: { datedValues?: { date?: Partial<GDate>; value?: string }[] } }[],
  months: string[],
): MonthlyMetrics[] {
  const zero = () => ({ views: 0, calls: 0, directions: 0, website: 0 });
  const by = new Map(months.map((m) => [m, zero()]));
  for (const s of series) {
    const group = GOOGLE_METRICS.find((m) => m.key === s.dailyMetric)?.group;
    if (!group) continue;
    for (const dv of s.timeSeries?.datedValues ?? []) {
      if (!dv.date?.year || !dv.date.month) continue;
      const month = `${dv.date.year}-${String(dv.date.month).padStart(2, "0")}`;
      const row = by.get(month);
      if (row) row[group] += Number(dv.value ?? 0) || 0;
    }
  }
  return months.map((m) => ({ month: m, values: by.get(m)! }));
}

/** 直近 n か月("YYYY-MM"、古い順。今月を含む) */
export function lastMonths(today: string, n: number): string[] {
  const [y, m] = today.split("-").map(Number);
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(Date.UTC(y, m - 1 - (n - 1 - i), 1));
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
  });
}

// ---- 口コミの返信の AI 下書き ----

/**
 * AI への指示(システム側)。投稿者の名前は渡さない。
 * persona = どんなお店か(例: 「日本の美容室」。LP のサイトの設定の業種から)
 */
export const reviewAiSystem = (persona: string) => `あなたは${persona}のオーナーとして、Google に投稿された口コミへの返信を書きます。
守ること:
- 丁寧で温かい日本語。200 文字程度まで。絵文字・ハッシュタグは使わない。
- 口コミに書かれていない事実(施術内容・担当者名・日付・料金)を作らない。
- 低い評価には、言い訳をせず、ご指摘への感謝とお詫び、改善の姿勢を短く伝える。個別の事情は「店舗までご連絡ください」と案内する。
- お客様の個人情報や来店履歴には触れない。
- 割引や特典を約束しない。`;

export function reviewAiPrompt(input: { shopName: string; stars: number; comment: string; instruction: string }): string {
  return [
    `# 店名\n${input.shopName}`,
    `# 口コミ\n評価: ${"★".repeat(input.stars)}${"☆".repeat(Math.max(0, 5 - input.stars))}(${input.stars} / 5)\n本文: ${input.comment.trim() || "(本文なし。評価だけの口コミ)"}`,
    input.instruction.trim() ? `# 返信の方針\n${input.instruction.trim().slice(0, 200)}` : "",
  ]
    .filter(Boolean)
    .join("\n\n");
}
