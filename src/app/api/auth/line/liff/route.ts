import { audit } from "@/lib/data/audit";
import { NextResponse, type NextRequest } from "next/server";
import { upsertLineCustomer, verifyIdToken } from "@/lib/line-login";
import { setMemberCookie } from "@/lib/member";
import { getBookingSettings } from "@/lib/settings";
import { apiGuard } from "@/lib/api-guard";

/**
 * LINE の中(LIFF)で予約ページを開いたときの自動ログイン。
 * LIFF SDK が持つ ID トークンを LINE に検証してもらい、同じお客様としてログイン Cookie を発行する(LINE ログイン画面を経由しない)
 */
export async function POST(request: NextRequest) {
  const off = await apiGuard("line"); // 設定 → API でオフなら 404
  if (off) return off;
  const s = await getBookingSettings();
  if (!s.lineChannelId || !s.liffId) return NextResponse.json({ error: "liff_not_configured" }, { status: 404 });
  let idToken = "";
  try {
    idToken = String(((await request.json()) as { idToken?: unknown }).idToken ?? "");
  } catch {}
  if (!idToken || idToken.length > 4096) return NextResponse.json({ error: "bad_request" }, { status: 400 });
  const identity = await verifyIdToken(idToken, s.lineChannelId);
  if (!identity) return NextResponse.json({ error: "invalid_token" }, { status: 401 });
  const customerId = await upsertLineCustomer(identity);
  await setMemberCookie(customerId);
  await audit("member.login", { actor: `customer:${customerId}`, targetType: "customer", targetId: customerId, details: { via: "LINE 内(LIFF)" }, withRequest: true });
  return NextResponse.json({ ok: true });
}
