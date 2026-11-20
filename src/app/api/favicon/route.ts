import { NextResponse, type NextRequest } from "next/server";
import { getFavicon } from "@/lib/settings";

/** 設定で変えたサイトのアイコン(ログイン不要)。未設定なら既定の /icon.svg へ */
export async function GET(request: NextRequest) {
  const f = await getFavicon().catch(() => null);
  if (!f) return NextResponse.redirect(new URL("/icon.svg", request.url), { headers: { "Cache-Control": "no-cache" } });
  // ?v= が今の版と一致するときだけ長く持たせる(古いページからの参照は毎回確かめる)
  const current = request.nextUrl.searchParams.get("v") === f.updatedAt;
  return new Response(Buffer.from(f.data, "base64"), {
    headers: {
      "Content-Type": "image/png",
      "Cache-Control": current ? "public, max-age=31536000, immutable" : "no-cache",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
