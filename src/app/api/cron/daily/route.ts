import { NextResponse } from "next/server";
import { audit } from "@/lib/data/audit";
import { generateMessageTasks } from "@/lib/data/messages";
import { closeDay, getUnclosedDays } from "@/lib/data/reports";
import { addDays, jstDate } from "@/lib/domain/time";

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
  const yesterday = addDays(today, -1);
  const toClose = [...new Set([...(await getUnclosedDays(today)), yesterday])];
  for (const d of toClose) await closeDay(d);
  const created = await generateMessageTasks(today);
  await audit("system.daily", { actor: "system", targetType: "system", details: { today, closedDays: toClose, createdMessageTasks: created } });

  return NextResponse.json({ today, closedDays: toClose, createdMessageTasks: created });
}
