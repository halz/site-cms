import { eq } from "drizzle-orm";
import { db } from "@/db/client";
import { settings } from "@/db/schema";
import { INITIAL_GUARD, type GuardState } from "@/lib/domain/login-guard";

export type ShopSettings = {
  shopName: string;
  shopPhone: string;
  openMin: number; // 開店(0時からの分)
  closeMin: number; // 閉店
  closedWeekdays: number[]; // 0=日 ... 6=土
  slotStepMin: number; // 予約時刻の刻み
  maxParallel: number; // 同時に施術できる人数(放置時間中の並行作業)
  defaultCycleDays: number; // メニューにサイクル未設定時の再来店目安
  templates: {
    reminder: string;
    thanks: string;
    revisit: string;
    birthday: string;
  };
};

export const DEFAULT_SETTINGS: ShopSettings = {
  shopName: "Rota Hair",
  shopPhone: "",
  openMin: 10 * 60,
  closeMin: 19 * 60,
  closedWeekdays: [], // 設定画面で指定
  slotStepMin: 15,
  maxParallel: 2,
  defaultCycleDays: 60,
  templates: {
    reminder:
      "{name}様\n{shop}です。明日{date} {time}〜のご予約（{menu}）をお待ちしております。\nご変更・キャンセルの際はお電話ください。{shopPhone}",
    thanks:
      "{name}様\n昨日は{shop}にご来店いただきありがとうございました。\n仕上がりで気になる点があればお気軽にご連絡ください。",
    revisit:
      "{name}様\n{shop}です。前回のご来店（{lastMenu}）から{days}日ほど経ちました。\nそろそろメンテナンスの時期かと思います。ご都合のよい日時をお知らせください。",
    birthday:
      "{name}様\nお誕生月おめでとうございます！{shop}より心ばかりのサービスをご用意しております。今月のご来店時にお声がけください。",
  },
};

const KEY = "shop";

export async function getSettings(): Promise<ShopSettings> {
  const row = await db.query.settings.findFirst({ where: eq(settings.key, KEY) });
  const saved = (row?.value ?? {}) as Partial<ShopSettings>;
  return {
    ...DEFAULT_SETTINGS,
    ...saved,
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
