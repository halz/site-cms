"use server";

import { revalidatePath, updateTag } from "next/cache";
import { headers } from "next/headers";
import { requireGod } from "@/lib/auth";
import { audit } from "@/lib/data/audit";
import { LP_CACHE_TAG } from "@/lib/data/lp";
import { offRedirectUrlError } from "@/lib/domain/lp";
import { isLpHost } from "@/lib/domain/lp-host";
import { getLpSettings, lpHosts, saveLpSettings } from "@/lib/lp/settings";
import type { PermissionsState } from "./actions";

function refresh() {
  updateTag(LP_CACHE_TAG); // 公開ページ(キャッシュ)にすぐ反映する
  revalidatePath("/", "layout");
}

/** いま開いている管理画面の URL(独自ドメインの LP から Web 予約へ移るときに使う) */
async function adminOrigin(): Promise<string | null> {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  if (!host || isLpHost(host, lpHosts())) return null;
  return `${h.get("x-forwarded-proto") ?? "https"}://${host}`;
}

/** 機能のオン・オフ(LP 作成)。有料機能なので、切り替えられるのはオーナー(Godmode)だけ */
export async function saveLpFeature(enabled: boolean): Promise<PermissionsState> {
  await requireGod();
  const s = await getLpSettings();
  if (s.enabled === enabled) return { ok: "変更はありません" };
  await saveLpSettings({ ...s, enabled, adminOrigin: (await adminOrigin()) ?? s.adminOrigin });
  await audit("settings.lp_feature", { actor: "owner", targetType: "settings", details: { enabled } });
  refresh();
  return { ok: enabled ? "LP 作成をオンにしました" : "LP 作成をオフにしました（公開中の LP も見えなくなります）" };
}

/** LP 機能がオフの間の、公開ページへのアクセスの扱い(404 のまま / 別の URL へ転送) */
export async function saveLpOffRedirect(_: PermissionsState, fd: FormData): Promise<PermissionsState> {
  await requireGod();
  const on = fd.get("offRedirect") === "on";
  const url = String(fd.get("offRedirectUrl") ?? "").trim();
  // オフにするだけなら URL は空でもよい(入力済みの URL は残す)
  if (on || url) {
    const error = offRedirectUrlError(url, lpHosts());
    if (error) return { error };
  }
  const s = await getLpSettings();
  const next = { ...s, offRedirect: on, offRedirectUrl: url ? new URL(url).toString() : null };
  if (s.offRedirect === next.offRedirect && s.offRedirectUrl === next.offRedirectUrl) return { ok: "変更はありません" };
  await saveLpSettings(next);
  await audit("settings.lp_redirect", { actor: "owner", targetType: "settings", details: { offRedirect: next.offRedirect, offRedirectUrl: next.offRedirectUrl } });
  refresh();
  return { ok: "保存しました" };
}
