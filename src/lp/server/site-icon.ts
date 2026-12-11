import "server-only";
import { lpHost } from "@/lp/host/server";

// 公開用のアイコン(/site-assets/icon/<版>。URL の作り方は src/lp/core/routing.ts の lpIconUrl)。
// 管理画面の /api/favicon は、robots.txt で拒否している(/api/ は常に拒否)うえ、独自ドメインでは開けないので、<head> からはこちらを指す

/** その版のアイコン。current = URL の版が今の版と一致する(長く持たせてよい)。設定していなければ null */
export async function getPublicIcon(version: string): Promise<{ contentType: string; data: Uint8Array; current: boolean } | null> {
  const img = await lpHost.icon.image();
  return img ? { contentType: img.contentType, data: img.data, current: img.version === version } : null;
}
