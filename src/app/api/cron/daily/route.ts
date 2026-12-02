import { NextResponse } from "next/server";
import { audit } from "@/lib/data/audit";
import { generateMessageTasks } from "@/lib/data/messages";
import { refreshSmsStatuses, sendDueRemindersBySms } from "@/lib/data/sms";
import { closeDay, getUnclosedDays } from "@/lib/data/reports";
import { addDays, jstDate } from "@/lib/domain/time";
import { isCmsMode } from "@/lib/app-mode";
import { runDailySocial } from "@/lib/social/daily";

/**
 * 毎朝の定期処理(Vercel Cron から呼ばれる)
 * 1. 前日までの未締め日報を自動で締める
 * 2. 今日送るべき連絡(リマインド・お礼・再来店・誕生月)を送信キューに積む
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const today = jstDate();
  // CMS モード(サイトの管理画面): 日報・連絡・SMS は無いので、Instagram・Google の取り込みだけ
  if (isCmsMode()) {
    const social = await runDailySocial().catch((e) => (console.error("Instagram・Google の定期処理に失敗", e), { error: true }));
    await audit("system.daily", { actor: "system", targetType: "system", details: { today, mode: "cms", social } });
    return NextResponse.json({ today, mode: "cms", social });
  }
  const yesterday = addDays(today, -1);
  const toClose = [...new Set([...(await getUnclosedDays(today)), yesterday])];
  for (const d of toClose) await closeDay(d);
  const created = await generateMessageTasks(today);
  // SMS(SMSLINK): 設定でオンならリマインドを自動送信し、送信中のまま残っている分の結果を確かめる
  // (失敗しても日報の締めや連絡の作成には影響させない)
  const smsReminders = await sendDueRemindersBySms(today).catch((e) => (console.error("SMS のリマインド送信に失敗", e), { sent: 0, failed: 0 }));
  const smsUpdated = await refreshSmsStatuses().catch((e) => (console.error("SMS の結果確認に失敗", e), 0));
  // Instagram・Google 連携(LP 作成がオンのとき): 投稿・口コミの取り込み、トークンの延長、営業時間の反映
  const social = await runDailySocial().catch((e) => (console.error("Instagram・Google の定期処理に失敗", e), { error: true }));
  await audit("system.daily", { actor: "system", targetType: "system", details: { today, closedDays: toClose, createdMessageTasks: created, smsReminders, smsUpdated, social } });

  return NextResponse.json({ today, closedDays: toClose, createdMessageTasks: created, smsReminders, smsUpdated, social });
}
