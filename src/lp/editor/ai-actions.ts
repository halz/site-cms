"use server";

import { AiError, generateJson } from "@/lib/ai/client";
import { getAiSettings, isAiFeatureReady } from "@/lib/ai/settings";
import { audit } from "@/lib/data/audit";
import { countLpAiThisMonth } from "@/lib/data/ai-usage";
import { getLpPage, loadLpData } from "@/lp/server/store";
import { lpAiRemaining } from "@/lib/domain/ai";
import { type LpSection, normalizeLpDoc } from "@/lp/core/doc";
import { applyProposal, LP_AI_INSTRUCTION_MAX, LP_AI_SYSTEM, lpAiPrompt, proposalSchema, textParts } from "@/lp/core/ai";
import { requireLpEdit } from "@/lp/server/guards";

export type AiSuggestResult = { ok: true; proposals: { summary: string; section: LpSection }[]; remaining: number | null } | { error: string };

/**
 * 選んだセクション(または、その中の 1 か所の文章)について、AI に 3 つの案を作ってもらう。
 * 案は返すだけで、下書きは変えない(編集画面で選んだときに反映する)
 */
export async function aiSuggest(pageId: number, input: { section: LpSection; part: string | null; instruction: string }): Promise<AiSuggestResult> {
  try {
    await requireLpEdit();
    const s = await getAiSettings();
    if (!s.lpAi.enabled || !(await isAiFeatureReady("lp", s))) return { error: "LP の AI 編集は使えない設定です（設定 → AI 連携）" };
    const remaining = lpAiRemaining(s, await countLpAiThisMonth());
    if (remaining === 0) return { error: "今月の AI 編集の上限に達しました。翌月から使えます" };

    const instruction = input.instruction.trim().slice(0, LP_AI_INSTRUCTION_MAX);
    if (!instruction) return { error: "どう直したいかを入力してください" };
    // 画面から来た内容は信用せず、保存のときと同じ検査を通す
    const [section] = normalizeLpDoc({ sections: [input.section] }).sections;
    if (!section) return { error: "セクションを読み取れませんでした" };
    const part = input.part && textParts(section).some((p) => p.path === input.part) ? input.part : null;

    const [page, data] = await Promise.all([getLpPage(pageId), loadLpData()]);
    if (!page) return { error: "この LP は削除されています" };

    const answer = await generateJson({
      feature: "lp",
      system: LP_AI_SYSTEM,
      prompt: lpAiPrompt({ section, part, instruction, data, pageTitle: page.title }),
      schema: proposalSchema(section.type),
      schemaName: "lp_section_proposals",
    });
    const proposals = answer.proposals.slice(0, 3).map((p) => ({ summary: p.summary.slice(0, 40), section: applyProposal(section, p.fields as Record<string, unknown>, part) }));
    if (!proposals.length) return { error: "AI から案が返ってきませんでした。言い方を変えてお試しください" };

    await audit("lp.ai_edit", {
      targetType: "lp",
      targetId: pageId,
      details: { title: page.title, section: section.type, part, instruction, provider: s.features.lp.provider, model: s.features.lp.model, proposals: proposals.length },
    });
    return { ok: true, proposals, remaining: remaining === null ? null : remaining - 1 };
  } catch (e) {
    return { error: e instanceof AiError ? e.message : e instanceof Error ? e.message : "AI に問い合わせできませんでした" };
  }
}
