import "server-only";
import { headers } from "next/headers";
import { lpHosts } from "@/lib/lp/settings";

/** 公開ページの URL を作るための情報(独自ドメインと、いま開いている管理画面の URL) */
export async function lpUrlOptions(): Promise<{ lpHosts: string[]; origin: string }> {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return { lpHosts: lpHosts(), origin: `${proto}://${host}` };
}
