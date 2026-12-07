import { NextResponse } from "next/server";
import { audit } from "@/lib/data/audit";
import { jstDate } from "@/lib/domain/time";
import { runDailySocial } from "@/lib/social/daily";

/**
 * 毎朝の定期処理(Vercel Cron から呼ばれる)
 * Instagram の投稿・Google の口コミの取り込み
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const today = jstDate();
  const social = await runDailySocial().catch((e) => (console.error("Instagram・Google の定期処理に失敗", e), { error: true }));
  await audit("system.daily", { actor: "system", targetType: "system", details: { today, social } });
  return NextResponse.json({ today, social });
}
