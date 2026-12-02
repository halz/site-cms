import "server-only";
import { headers } from "next/headers";
import { isLpHost } from "@/lp/core/routing";
import { getLpSettings, lpHosts, saveLpSettings } from "./settings";

async function hostAndProto(): Promise<{ host: string | null; proto: string }> {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  return { host, proto: h.get("x-forwarded-proto") ?? (host?.startsWith("localhost") ? "http" : "https") };
}

/** いま開いている管理画面の URL(例: https://rota-hairsalon.vercel.app)。LP の独自ドメインからのアクセスなら null */
export async function currentAdminOrigin(): Promise<string | null> {
  const { host, proto } = await hostAndProto();
  if (!host || isLpHost(host, lpHosts())) return null;
  return `${proto}://${host}`;
}

/** いまのアクセスが管理画面のドメインか(LP の独自ドメインでなければ true) */
export async function isAdminDomain(): Promise<boolean> {
  const { host } = await hostAndProto();
  return !isLpHost(host, lpHosts());
}

/**
 * 管理画面の URL を覚えておく。独自ドメインの LP から Web 予約へ移るとき、このドメインの /book へ案内するため
 * (公開や機能のオンは管理画面から行うので、そのときのアクセス先を使う)
 */
export async function rememberAdminOrigin(): Promise<void> {
  const origin = await currentAdminOrigin();
  if (!origin) return;
  const s = await getLpSettings();
  if (s.adminOrigin !== origin) await saveLpSettings({ ...s, adminOrigin: origin });
}

/** 公開ページの URL を作るための情報(独自ドメインと、いま開いている管理画面の URL) */
export async function lpUrlOptions(): Promise<{ lpHosts: string[]; origin: string }> {
  const { host, proto } = await hostAndProto();
  return { lpHosts: lpHosts(), origin: `${proto}://${host ?? "localhost:3000"}` };
}
