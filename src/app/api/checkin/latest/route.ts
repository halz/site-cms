import { NextResponse, type NextRequest } from "next/server";
import { latestCheckinEvents } from "@/lib/data/checkins";
import { getCheckinSettings } from "@/lib/settings";
import { apiGuard } from "@/lib/api-guard";

/** 管理画面が数秒ごとに呼ぶ: since より後のチェックイン(来店)を返す。管理者セッションは proxy で確認済み */
export async function GET(request: NextRequest) {
  const off = await apiGuard("checkin"); // 設定 → API でオフなら 404
  if (off) return off;
  if (!(await getCheckinSettings()).enabled) return NextResponse.json({ error: "disabled" }, { status: 404 });
  const raw = request.nextUrl.searchParams.get("since");
  const since = raw == null || raw === "" ? null : Number(raw);
  if (since != null && !Number.isInteger(since)) return NextResponse.json({ error: "bad since" }, { status: 400 });
  const events = await latestCheckinEvents(since);
  return NextResponse.json({ events }, { headers: { "Cache-Control": "no-store" } });
}
