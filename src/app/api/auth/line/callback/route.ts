import { audit } from "@/lib/data/audit";
import { NextResponse, type NextRequest } from "next/server";
import { exchangeCode, LINE_STATE_COOKIE, upsertLineCustomer } from "@/lib/line-login";
import { safeBookPath, setMemberCookie } from "@/lib/member";
import { safeEqual } from "@/lib/safe-equal";
import { getBookingSettings } from "@/lib/settings";
import { apiGuard } from "@/lib/api-guard";

/** LINE から戻ってきた: state を確かめ、ID トークンを検証して、顧客を自動登録・ログイン */
export async function GET(request: NextRequest) {
  const off = await apiGuard("line"); // 設定 → API でオフなら 404
  if (off) return off;
  const sp = request.nextUrl.searchParams;
  let saved: { state?: string; nonce?: string; next?: string } = {};
  try {
    saved = JSON.parse(request.cookies.get(LINE_STATE_COOKIE)?.value ?? "{}");
  } catch {}
  const next = safeBookPath(saved.next);
  const fail = (reason: string) => {
    const res = NextResponse.redirect(new URL(`/book/login?error=${reason}&next=${encodeURIComponent(next)}`, request.url));
    res.cookies.delete({ name: LINE_STATE_COOKIE, path: "/api/auth/line" });
    return res;
  };

  // お客様が LINE の画面で「キャンセル」した
  if (sp.get("error")) return fail("cancelled");
  const code = sp.get("code");
  const state = sp.get("state");
  if (!code || !state || !saved.state || !saved.nonce || !safeEqual(state, saved.state)) return fail("state");

  const s = await getBookingSettings();
  if (!s.lineChannelId || !s.lineChannelSecret) return fail("setup");
  const identity = await exchangeCode({
    code,
    redirectUri: new URL("/api/auth/line/callback", request.url).toString(),
    channelId: s.lineChannelId,
    channelSecret: s.lineChannelSecret,
    nonce: saved.nonce,
  });
  if (!identity) return fail("token");

  const customerId = await upsertLineCustomer(identity);
  await setMemberCookie(customerId);
  await audit("member.login", { actor: `customer:${customerId}`, targetType: "customer", targetId: customerId, details: { via: "LINE ログイン" }, withRequest: true });
  const res = NextResponse.redirect(new URL(next, request.url));
  res.cookies.delete({ name: LINE_STATE_COOKIE, path: "/api/auth/line" });
  return res;
}
