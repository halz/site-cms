"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { isGodMode } from "@/lib/auth";
import { generateJson } from "@/lib/ai/client";
import { getAiSettings, isAiFeatureReady } from "@/lib/ai/settings";
import { audit } from "@/lib/data/audit";
import { countLpAiThisMonth } from "@/lib/data/ai-usage";
import { lpAiRemaining } from "@/lib/domain/ai";
import { socialAccess } from "@/lib/social/access";
import { approvePost, cancelPost, createDraft, deleteAccount, listAccounts } from "@/lib/social/publishing/store";
import { isPublishingProvider, providerNames, publishingPath } from "@/lib/social/publishing/web";

type Notice = "draft" | "scheduled" | "cancelled" | "disconnected" | "forbidden" | "invalid" | "failed";
const back = (notice: Notice) => redirect(`${publishingPath}?notice=${notice}`);
const value = (fd: FormData, key: string) => String(fd.get(key) ?? "").trim();

const ImageUrl = z.url({ protocol: /^https$/ }).max(2048);
const AiDraft = z.object({ text: z.string() });

export async function saveDraft(fd: FormData): Promise<void> {
  if (process.env.VERCEL_ENV === "preview" || !(await socialAccess()).manage) return back("forbidden");
  const [provider, ...parts] = value(fd, "destination").split(":");
  const accountId = parts.join(":");
  const text = value(fd, "text");
  const imageUrl = value(fd, "imageUrl");
  if (!isPublishingProvider(provider) || !accountId || !text || [...text].length > (provider === "facebook" ? 5000 : 2200) ||
      (imageUrl && (!ImageUrl.safeParse(imageUrl).success || new URL(imageUrl).username || new URL(imageUrl).password)) ||
      (provider === "instagram" && !imageUrl) || (provider === "x" && (imageUrl || [...text].length > 280))) return back("invalid");
  const accounts = await listAccounts().catch(() => null);
  if (!accounts) return back("failed");
  if (!accounts.some((a) => a.accountId === accountId && a.provider === provider)) return back("invalid");
  try {
    const id = await createDraft({ provider, accountId, text, imageUrl: imageUrl || null });
    await audit("social.publish.draft", { targetType: "system", details: { id, provider } });
  } catch {
    return back("failed");
  }
  return back("draft");
}

export async function approveDraft(fd: FormData): Promise<void> {
  if (process.env.VERCEL_ENV === "preview" || !(await socialAccess()).manage) return back("forbidden");
  if (process.env.SOCIAL_PUBLISH_ENABLED !== "1") return back("forbidden");
  const id = Number(value(fd, "id"));
  const input = value(fd, "scheduledAt");
  const at = new Date(`${input}:00+09:00`);
  if (!Number.isSafeInteger(id) || id <= 0 || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(input) ||
      !Number.isFinite(at.valueOf()) || new Date(at.valueOf() + 9 * 3600_000).toISOString().slice(0, 16) !== input ||
      at.valueOf() <= Date.now()) return back("invalid");
  try {
    await approvePost(id, at.toISOString());
    await audit("social.publish.approve", { targetType: "system", details: { id, at: at.toISOString() } });
  } catch {
    return back("failed");
  }
  return back("scheduled");
}

export async function cancelDraft(fd: FormData): Promise<void> {
  if (process.env.VERCEL_ENV === "preview" || !(await socialAccess()).manage) return back("forbidden");
  const id = Number(value(fd, "id"));
  if (!Number.isSafeInteger(id) || id <= 0) return back("invalid");
  try {
    await cancelPost(id);
    await audit("social.publish.cancel", { targetType: "system", details: { id } });
  } catch {
    return back("failed");
  }
  return back("cancelled");
}

export async function disconnectPublishingAccount(fd: FormData): Promise<void> {
  if (process.env.VERCEL_ENV === "preview" || !(await isGodMode()) || !(await socialAccess()).manage) return back("forbidden");
  const provider = value(fd, "provider");
  const accountId = value(fd, "accountId");
  if (!isPublishingProvider(provider) || !accountId) return back("invalid");
  try {
    await deleteAccount(provider, accountId);
    await audit("social.publish.disconnect", { targetType: "system", details: { provider } });
  } catch {
    return back("failed");
  }
  return back("disconnected");
}

export async function suggestText(provider: string, brief: string): Promise<{ text?: string; error?: string }> {
  if (process.env.VERCEL_ENV === "preview" || !(await socialAccess()).manage) return { error: "権限がありません" };
  if (typeof provider !== "string" || typeof brief !== "string" || !isPublishingProvider(provider) || !brief.trim() || brief.length > 1500) {
    return { error: "投稿先と要点（1,500文字以内）を入力してください" };
  }
  try {
    const settings = await getAiSettings();
    if (!settings.lpAi.enabled || !(await isAiFeatureReady("lp", settings))) return { error: "設定 → AI 連携で「LP の AI 編集」を有効にしてください" };
    if (lpAiRemaining(settings, await countLpAiThisMonth()) === 0) return { error: "今月の AI の上限に達しました" };
    const result = await generateJson({
      feature: "lp",
      system: "SNS投稿の下書きを作る。入力された事実だけを使い、日時・値段・実績・リンクを捏造しない。返すのは投稿本文のみ。",
      prompt: `投稿先: ${providerNames[provider]}。最大 ${provider === "x" ? "日本語130" : "600"} 文字。投稿の要点:\n${brief.trim()}`,
      schema: AiDraft, schemaName: "social_post_draft", maxTokens: 1000,
    });
    const text = result.text.trim();
    if (!text) return { error: "下書きが返りませんでした" };
    await audit("social.publish.ai", { targetType: "system", details: { provider, model: settings.features.lp.model } });
    return { text };
  } catch {
    return { error: "AIの下書きを作成できませんでした" };
  }
}
