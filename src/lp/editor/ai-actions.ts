"use server";

import { lpHost } from "@/lp/host/server";
import { getLpPage } from "@/lp/server/store";
import { type LpSection, normalizeLpDoc } from "@/lp/core/doc";
import { applyProposal, LP_AI_INSTRUCTION_MAX, lpAiPrompt, lpAiSystem, textParts } from "@/lp/core/ai";
import { proposalSchema } from "@/lp/sections/ai-schemas";
import { requireLpEdit } from "@/lp/server/guards";

export type AiSuggestResult = { ok: true; proposals: { summary: string; section: LpSection }[]; remaining: number | null } | { error: string };

/**
 * 選んだセクション(または、その中の 1 か所の文章)について、AI に 3 つの案を作ってもらう。
 * 案は返すだけで、下書きは変えない(編集画面で選んだときに反映する)
 */
export async function aiSuggest(pageId: number, input: { section: LpSection; part: string | null; instruction: string }): Promise<AiSuggestResult> {
  try {
    await requireLpEdit();
    const ai = await lpHost.ai.status();
    if (!ai.ready) return { error: "LP の AI 編集は使えない設定です（設定 → AI 連携）" };
    const remaining = ai.remaining;
    if (remaining === 0) return { error: "今月の AI 編集の上限に達しました。翌月から使えます" };

    const instruction = input.instruction.trim().slice(0, LP_AI_INSTRUCTION_MAX);
    if (!instruction) return { error: "どう直したいかを入力してください" };
    // 画面から来た内容は信用せず、保存のときと同じ検査を通す
    const [section] = normalizeLpDoc({ sections: [input.section] }).sections;
    if (!section) return { error: "セクションを読み取れませんでした" };
    const part = input.part && textParts(section).some((p) => p.path === input.part) ? input.part : null;

    const [page, data] = await Promise.all([getLpPage(pageId), lpHost.data.load({ live: false })]);
    if (!page) return { error: "この LP は削除されています" };

    const answer = await lpHost.ai.generate({
      system: lpAiSystem(await lpHost.ai.persona()),
      prompt: lpAiPrompt({ section, part, instruction, data, pageTitle: page.title }),
      schema: proposalSchema(section.type),
      schemaName: "lp_section_proposals",
    });
    const proposals = answer.proposals.slice(0, 3).map((p) => ({ summary: p.summary.slice(0, 40), section: applyProposal(section, p.fields as Record<string, unknown>, part) }));
    if (!proposals.length) return { error: "AI から案が返ってきませんでした。言い方を変えてお試しください" };

    await lpHost.audit.record("lp.ai_edit", {
      pageId,
      details: { title: page.title, section: section.type, part, instruction, provider: ai.provider, model: ai.model, proposals: proposals.length },
    });
    return { ok: true, proposals, remaining: remaining === null ? null : remaining - 1 };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "AI に問い合わせできませんでした" };
  }
}
