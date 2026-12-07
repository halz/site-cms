import { createHash } from "node:crypto";
import { audit } from "@/lib/data/audit";
import { NextResponse, type NextRequest } from "next/server";
import { upsertLineCustomer } from "@/lib/line-login";
import { safeBookPath, setMemberCookie } from "@/lib/member";
import { apiGuard } from "@/lib/api-guard";

/** 開発用(next dev のみ): LINE を使わずにお客様としてログインする。本番・プレビューでは 404 */
export async function GET(request: NextRequest) {
  const off = await apiGuard("line"); // 設定 → API でオフなら 404
  if (off) return off;
  if (process.env.NODE_ENV !== "development") return new NextResponse("Not Found", { status: 404 });
  const name = request.nextUrl.searchParams.get("name") || "テスト 花子";
  const sub = "U" + createHash("sha256").update(name).digest("hex").slice(0, 32);
  const id = await upsertLineCustomer({ sub, name });
  await setMemberCookie(id);
  await audit("member.login", { actor: `customer:${id}`, targetType: "customer", targetId: id, details: { via: "開発用" }, withRequest: true });
  return NextResponse.redirect(new URL(safeBookPath(request.nextUrl.searchParams.get("next")), request.url));
}
