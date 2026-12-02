"use server";

import { revalidatePath, updateTag } from "next/cache";
import { requireGod } from "@/lib/auth";
import { audit } from "@/lib/data/audit";
import { LP_CACHE_TAG } from "@/lp/server/store";
import { offRedirectUrlError } from "@/lp/core/doc";
import { currentAdminOrigin } from "@/lp/server/origin";
import { getLpSettings, lpHosts, saveLpSettings } from "@/lp/server/settings";
import type { PermissionsState } from "./actions";

function refresh() {
  updateTag(LP_CACHE_TAG); // 公開ページ(キャッシュ)にすぐ反映する
  revalidatePath("/", "layout");
}

/** 機能のオン・オフ(LP 作成)。有料機能なので、切り替えられるのはオーナー(Godmode)だけ */
export async function saveLpFeature(enabled: boolean): Promise<PermissionsState> {
  await requireGod();
  const s = await getLpSettings();
  if (s.enabled === enabled) return { ok: "変更はありません" };
  await saveLpSettings({ ...s, enabled, adminOrigin: (await currentAdminOrigin()) ?? s.adminOrigin });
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
