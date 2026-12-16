"use server";

import { revalidatePath } from "next/cache";
import { requireAuth } from "@/lib/auth";
import { inheritedText } from "@/lib/mycrm/format";
import { importMycrm } from "@/lib/mycrm/sync";
import { invalidateLpInAction } from "@/lp/public";

export type InfoRefreshState = { ok?: string; error?: string } | null;

/** 取り込み直す間隔の下限(秒)。連打しても MyCRM に届くのは、この間隔に 1 回だけ(判定は DB の条件つきの印で、サーバーが何台でも同じ) */
const REFRESH_GAP_SEC = 30;

/** 「今すぐ取り込む」。ふつうのスタッフも押せる(接続の設定は変えない・読み込むだけ) */
export async function refreshMycrmInfo(): Promise<InfoRefreshState> {
  await requireAuth();
  const o = await importMycrm({ force: true, minGapSec: REFRESH_GAP_SEC });
  switch (o.status) {
    case "ok":
      invalidateLpInAction(); // 公開ページ・編集画面の内容が変わるかもしれない
      revalidatePath("/admin/settings/mycrm-info");
      return { ok: inheritedText(o.snapshot) };
    case "skipped":
    case "busy":
      return { ok: "少し前に取り込んだばかりです。しばらくしてから、もう一度押してください" };
    case "failed":
      return { error: "MyCRM から取り込めませんでした。しばらくしてからもう一度試してください(つながらないときは、オーナーが「MyCRM 連携」で確かめます)" };
    case "discarded":
      return { error: "取り込みの途中で設定が変わったため、結果は使いませんでした。もう一度押してください" };
    default:
      return { error: "MyCRM とつながっていません" };
  }
}
