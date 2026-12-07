import "server-only";
import { NextResponse } from "next/server";
import type { ApiSwitchKey } from "@/lib/domain/api-switches";
import { isApiEnabled } from "@/lib/settings";

/** オフの API なら 404 の応答を返す(オンなら null)。設定 → API で切り替える。既定はオフ */
export async function apiGuard(key: ApiSwitchKey): Promise<NextResponse | null> {
  return (await isApiEnabled(key)) ? null : new NextResponse("Not Found", { status: 404 });
}
