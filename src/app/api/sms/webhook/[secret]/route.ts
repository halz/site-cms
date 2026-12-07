import { NextResponse } from "next/server";
import { applySmsDelivery } from "@/lib/data/sms";
import { safeEqual } from "@/lib/safe-equal";
import { toDelivery } from "@/lib/notify/smslink";
import { getSmsSettings } from "@/lib/settings";
import { apiGuard } from "@/lib/api-guard";

/**
 * SMSLINK(CPaaS NOW)からの Webhook。配信結果(届いた・届かなかった)を送信記録に反映する。
 * 署名が無いので、URL に入れた推測できない値(設定の webhookSecret)で確かめる。200 以外だと 10 分おきに 5 回まで再送される
 */
export async function POST(request: Request, { params }: { params: Promise<{ secret: string }> }) {
  const off = await apiGuard("sms"); // 設定 → API でオフなら 404
  if (off) return off;
  const { secret } = await params;
  const s = await getSmsSettings();
  if (!s.webhookSecret || !safeEqual(secret, s.webhookSecret)) return new NextResponse("Not Found", { status: 404 });
  let body: { event?: string; payload?: { delivery_order_id?: number; deliveries?: Parameters<typeof toDelivery>[1][] } } = {};
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: true }); // 形が違うものは無視(再送させない)
  }
  if (body.event === "short_message_delivery:completed" || body.event === "short_message_delivery:failed") {
    const orderId = body.payload?.delivery_order_id;
    if (typeof orderId === "number") {
      const d = toDelivery(orderId, body.payload?.deliveries?.[0], body.event.endsWith("completed") ? "completed" : "failed");
      await applySmsDelivery(d);
    }
  }
  // ping(疎通確認)やその他のイベントは受け取るだけ
  return NextResponse.json({ ok: true });
}
