"use server";

import { revalidatePath } from "next/cache";
import { lpImageProblem, sniffImageType } from "@/lp/core/doc";
import { parseLineId, parseSnsAccount, SNS_ACCOUNT_KINDS, type SnsAccountKind } from "@/lp/core/sns";
import { lpHost } from "@/lp/host/server";
import { invalidateLpInAction } from "@/lp/server/cache";
import { requireLpPublish } from "@/lp/server/guards";
import { deleteLineQr, saveLineQr } from "@/lp/server/line-qr";
import { getLpSettings, saveLpSettings } from "@/lp/server/settings";
import { listLpNavPages } from "@/lp/server/store";

/** fields = 欄ごとの理由(直す欄の下に 1 行で出す) */
export type LpSnsState = { error?: string; ok?: string; fields?: Record<string, string> } | null;

/**
 * 「SNS・連絡先」のカードを保存する。「サイトの設定」と同じく、公開できる人だけ。
 * 入力はここで検査し直す(画面の確認は、書き換えた送信では守られない)。使えない入力が 1 つでもあれば、何も保存しない
 */
export async function saveLpSns(_: LpSnsState, fd: FormData): Promise<LpSnsState> {
  try {
    await requireLpPublish();
  } catch (e) {
    return { error: e instanceof Error ? e.message : "保存できませんでした" };
  }
  const s = await getLpSettings();
  const next = { ...s.sns };
  const fields: Record<string, string> = {};

  // 欄が無い送信は、その項目を変えない
  for (const kind of SNS_ACCOUNT_KINDS) {
    if (!fd.has(kind)) continue;
    const r = parseSnsAccount(kind as SnsAccountKind, String(fd.get(kind) ?? ""));
    if (r.ok) next[kind] = r.url;
    else fields[kind] = r.reason;
  }
  if (fd.has("lineId")) {
    const r = parseLineId(String(fd.get("lineId") ?? ""));
    if (r.ok) next.lineId = r.id;
    else fields.lineId = r.reason;
  }
  if (fd.has("privacyPageId")) {
    const raw = String(fd.get("privacyPageId") ?? "");
    if (!raw) next.privacyPageId = null;
    else {
      const id = Number(raw);
      const pages = await listLpNavPages();
      if (Number.isSafeInteger(id) && pages.some((p) => p.id === id)) next.privacyPageId = id;
      else fields.privacyPageId = "このサイトにあるページを選んでください。";
    }
  }
  if (fd.has("confirmEmbeds")) next.confirmEmbeds = fd.get("confirmEmbeds") === "on";

  // LINE の QR 画像: 新しく選んだ(差し替え)・外す・そのまま。先に検査だけして、保存は最後
  let newQr: { type: NonNullable<ReturnType<typeof sniffImageType>>; bytes: Uint8Array } | null = null;
  const file = fd.get("lineQr");
  if (file instanceof File && file.size > 0) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const problem = lpImageProblem(bytes, 0);
    if (problem) fields.lineQr = problem;
    else newQr = { type: sniffImageType(bytes)!, bytes };
  }
  if (Object.keys(fields).length) return { error: "入力を直してください。直すまで、何も保存していません", fields };

  const removeQr = !newQr && fd.get("removeLineQr") === "1" && Boolean(s.sns.lineQr);
  if (newQr) next.lineQr = await saveLineQr(newQr.type, newQr.bytes);
  else if (removeQr) {
    await deleteLineQr();
    next.lineQr = null;
  }

  // 変わった項目の名前だけを記録に残す(アカウント・LINE ID の中身は残さない)
  const changed = (Object.keys(next) as (keyof typeof next)[]).filter((k) => next[k] !== s.sns[k]);
  if (!changed.length) return { ok: "変更はありません" };
  await saveLpSettings({ ...s, sns: next });
  await lpHost.audit.record("lp.settings", { pageId: null, details: { sns: changed } });
  // 公開ページの下のアイコン・SNS のセクション・検索への情報が変わる
  invalidateLpInAction();
  revalidatePath("/admin/lp");
  revalidatePath("/admin/settings");
  return { ok: "保存しました" };
}
