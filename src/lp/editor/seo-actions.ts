"use server";

import { revalidatePath } from "next/cache";
import { lpImageProblem, sniffImageType } from "@/lp/core/doc";
import { imageSize } from "@/lp/core/image-size";
import { parseVerificationCode, resolveSchemaType, SCHEMA_TYPES, SEO_LIMITS, type LpSeoSettings, type SchemaType } from "@/lp/core/seo-settings";
import { lpHost } from "@/lp/host/server";
import { invalidateLpInAction } from "@/lp/server/cache";
import { requireLpPublish } from "@/lp/server/guards";
import { getLpSettings, saveLpSettings } from "@/lp/server/settings";
import { deleteShareImage, saveShareImage } from "@/lp/server/share-image";

export type LpSeoSettingsState = { error?: string; ok?: string } | null;

const len = (v: string) => Array.from(v).length;
const on = (fd: FormData, name: string, fallback: boolean) => (fd.has(name) ? fd.get(name) === "on" : fallback);

/**
 * 「検索と AI への表示」の設定を保存する。公開できる人だけ(画面を開けるだけの人は保存できない)。
 * 入力はここで検査し直す(画面の上限は、書き換えた送信では守られない)
 */
export async function saveLpSeoSettings(_: LpSeoSettingsState, fd: FormData): Promise<LpSeoSettingsState> {
  try {
    await requireLpPublish();
  } catch (e) {
    return { error: e instanceof Error ? e.message : "保存できませんでした" };
  }
  const s = await getLpSettings();

  const siteName = String(fd.get("siteName") ?? "").replace(/\s+/g, " ").trim();
  if (len(siteName) > SEO_LIMITS.siteName) return { error: `サイト名は ${SEO_LIMITS.siteName} 文字までです（いまは ${len(siteName)} 文字）` };
  const siteDescription = String(fd.get("siteDescription") ?? "").replace(/\r\n?/g, "\n").trim();
  if (len(siteDescription) > SEO_LIMITS.siteDescription) return { error: `サイトの説明は ${SEO_LIMITS.siteDescription} 文字までです（いまは ${len(siteDescription)} 文字）` };

  const google = parseVerificationCode(String(fd.get("googleVerification") ?? ""));
  if (!google.ok) return { error: "Google の所有確認コードが正しい形ではありません。英数字と - _ の 10〜120 文字を入れてください" };
  const bing = parseVerificationCode(String(fd.get("bingVerification") ?? ""));
  if (!bing.ok) return { error: "Bing の所有確認コードが正しい形ではありません。英数字と - _ の 10〜120 文字を入れてください" };

  const picked = String(fd.get("schemaType") ?? "");
  const type = (SCHEMA_TYPES as readonly string[]).includes(picked) ? (picked as SchemaType) : null;
  // 業種から決まる種類のまま選んでいるときは「決めていない」として保存する(あとで業種を変えたら、種類も付いてくる)
  const schemaType: SchemaType | "" = type && type !== resolveSchemaType("", s.businessKind) ? type : "";

  // シェアしたときの画像: 新しく選んだ(差し替え)・外す・そのまま
  let { shareImage, shareImageWidth, shareImageHeight } = s;
  const file = fd.get("shareImage");
  let imageChanged = false;
  if (file instanceof File && file.size > 0) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const problem = lpImageProblem(bytes, 0);
    if (problem) return { error: problem };
    const size = imageSize(bytes);
    if (!size) return { error: "この写真の大きさを読み取れませんでした。別の写真を選んでください" };
    shareImage = await saveShareImage(sniffImageType(bytes)!, bytes);
    shareImageWidth = size.width;
    shareImageHeight = size.height;
    imageChanged = true;
  } else if (fd.get("removeShareImage") === "1" && shareImage) {
    await deleteShareImage();
    shareImage = null;
    shareImageWidth = 0;
    shareImageHeight = 0;
    imageChanged = true;
  }

  const next: LpSeoSettings = {
    ...s,
    schemaType,
    siteName,
    siteDescription,
    shareImage,
    shareImageWidth,
    shareImageHeight,
    indexable: on(fd, "indexable", s.indexable),
    aiSearch: on(fd, "aiSearch", s.aiSearch),
    aiTraining: on(fd, "aiTraining", s.aiTraining),
    googleVerification: google.code,
    bingVerification: bing.code,
    indexNow: on(fd, "indexNow", s.indexNow),
    indexNowKey: s.indexNowKey || Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join(""),
    llmsTxt: on(fd, "llmsTxt", s.llmsTxt),
  };
  await saveLpSettings({ ...s, ...next });

  // 記録には、変えた項目の名前だけを残す(所有確認コードや IndexNow のキーの値は残さない)
  const keys = ["schemaType", "siteName", "siteDescription", "indexable", "aiSearch", "aiTraining", "googleVerification", "bingVerification", "indexNow", "llmsTxt"] as const;
  const changed: string[] = keys.filter((k) => s[k] !== next[k]);
  if (imageChanged) changed.push("shareImage");
  const flags = Object.fromEntries((["indexable", "aiSearch", "aiTraining", "indexNow", "llmsTxt"] as const).filter((k) => s[k] !== next[k]).map((k) => [k, [s[k], next[k]]]));
  await lpHost.audit.record("lp.settings", { pageId: null, details: { search: changed, ...flags } });

  // 公開ページの <head>・robots.txt・sitemap.xml が変わる
  invalidateLpInAction();
  revalidatePath("/admin/settings");
  revalidatePath("/admin/settings/search");
  return { ok: changed.length ? "保存しました" : "変更はありません" };
}
