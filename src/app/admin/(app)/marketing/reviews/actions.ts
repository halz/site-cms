"use server";

import { revalidatePath } from "next/cache";
import { lpAiPersona } from "@/lp/public";
import { z } from "zod";
import { AiError, generateJson } from "@/lib/ai/client";
import { getAiSettings, isAiFeatureReady } from "@/lib/ai/settings";
import { audit } from "@/lib/data/audit";
import { countLpAiThisMonth } from "@/lib/data/ai-usage";
import { lpAiRemaining } from "@/lib/domain/ai";
import { REVIEW_REPLY_MAX, reviewAiPrompt, reviewAiSystem } from "@/lib/domain/social";
import { getEffectiveSettings } from "@/lib/shop-info";
import { requireSocialManage } from "@/lib/social/access";
import { replyToReview } from "@/lib/social/google";
import { SocialApiError } from "@/lib/social/http";
import { getReview, setReviewReply } from "@/lib/social/store";

export type ReplyState = { error?: string; ok?: string } | null;

// 返信・返信の削除・AI の下書きで共通(30 日より古い行も「無い」として扱う)。
const REVIEW_NOT_FOUND = "口コミが見つかりません。画面を開き直してください";

const msg = (e: unknown, fallback: string) => (e instanceof SocialApiError || e instanceof AiError || e instanceof Error ? e.message : fallback);

/** 口コミに返信する(Google に送り、ここにも写す)。返信は Google 上でだれでも見られる */
export async function replyReview(_: ReplyState, fd: FormData): Promise<ReplyState> {
  try {
    await requireSocialManage();
    const review = await getReview(String(fd.get("id") ?? ""));
    if (!review) return { error: REVIEW_NOT_FOUND };
    const comment = String(fd.get("comment") ?? "").trim();
    if (!comment) return { error: "返信を入力してください" };
    if (comment.length > REVIEW_REPLY_MAX) return { error: `返信は ${REVIEW_REPLY_MAX} 文字までにしてください` };
    await replyToReview(review.name, comment);
    await setReviewReply(review.id, comment);
    await audit("social.review_reply", { targetType: "system", details: { reviewId: review.id, stars: review.stars, edit: review.replyComment != null } });
    revalidatePath("/admin/marketing/reviews");
    revalidatePath("/admin/marketing");
    return { ok: "返信しました" };
  } catch (e) {
    return { error: msg(e, "返信できませんでした") };
  }
}

export async function deleteReply(id: string): Promise<ReplyState> {
  try {
    await requireSocialManage();
    const review = await getReview(id);
    if (!review) return { error: REVIEW_NOT_FOUND };
    if (!review.replyComment) return { error: "返信はありません" };
    await replyToReview(review.name, null);
    await setReviewReply(review.id, null);
    await audit("social.review_reply_delete", { targetType: "system", details: { reviewId: review.id, stars: review.stars } });
    revalidatePath("/admin/marketing/reviews");
    revalidatePath("/admin/marketing");
    return { ok: "返信を削除しました" };
  } catch (e) {
    return { error: msg(e, "削除できませんでした") };
  }
}

const ReplySchema = z.object({ reply: z.string().describe("口コミへの返信の文章(200 文字程度まで)") });

/**
 * 返信の下書きを AI に作ってもらう(LP の AI 編集の接続先・月の上限を使う)。
 * AI に渡すのは星の数と口コミの本文だけ(投稿者の名前は渡さない)
 */
export async function draftReply(id: string, instruction: string): Promise<{ text?: string; error?: string }> {
  try {
    await requireSocialManage();
    const s = await getAiSettings();
    if (!s.lpAi.enabled || !(await isAiFeatureReady("lp", s))) return { error: "AI の下書きは使えない設定です（設定 → AI 連携 の「LP の AI 編集」）" };
    if (lpAiRemaining(s, await countLpAiThisMonth()) === 0) return { error: "今月の AI の上限に達しました。翌月から使えます" };
    const review = await getReview(id);
    if (!review) return { error: REVIEW_NOT_FOUND };
    const shop = await getEffectiveSettings();
    const answer = await generateJson({
      feature: "lp",
      system: reviewAiSystem(await lpAiPersona()),
      prompt: reviewAiPrompt({ shopName: shop.shopName, stars: review.stars, comment: review.comment ?? "", instruction }),
      schema: ReplySchema,
      schemaName: "review_reply",
      maxTokens: 2000,
    });
    const text = answer.reply.trim().slice(0, REVIEW_REPLY_MAX);
    if (!text) return { error: "AI から下書きが返ってきませんでした" };
    await audit("social.review_ai", { targetType: "system", details: { reviewId: review.id, stars: review.stars, provider: s.features.lp.provider, model: s.features.lp.model } });
    return { text };
  } catch (e) {
    return { error: msg(e, "AI に問い合わせできませんでした") };
  }
}
