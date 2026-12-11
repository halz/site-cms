"use server";

import { z } from "zod";
import { lpHost } from "@/lp/host/server";
import { getLpPage } from "@/lp/server/store";
import { normalizeLpDoc } from "@/lp/core/doc";
import { buildDraftPrompt, cleanDraft, DRAFT_MESSAGES, type DraftTarget, draftSystem, REFUSAL_MESSAGE } from "@/lp/core/seo-draft";
import { requireLpEdit } from "@/lp/server/guards";

/** error = 画面に出す 1 行(欄は変えない)。remaining は、使えば 1 減った今月の残り(上限なしは null) */
export type AiDraftResult = { ok: true; text: string; remaining: number | null } | { error: string; remaining?: number | null };

/** AI の答えの形: 下書き 1 つだけ */
const draftAnswer = z.object({ text: z.string() });

/** 画面から来た欄の場所を、決まった形だけに絞る(それ以外は null) */
function toTarget(v: unknown): DraftTarget | null {
  const o = v && typeof v === "object" ? (v as Record<string, unknown>) : null;
  if (!o) return null;
  if (o.kind === "title" || o.kind === "description") return { kind: o.kind };
  if (o.kind === "alt" && typeof o.sectionId === "string" && typeof o.altPath === "string" && o.sectionId.length <= 100 && o.altPath.length <= 200) return { kind: "alt", sectionId: o.sectionId, altPath: o.altPath };
  return null;
}

/**
 * 欄 1 つぶんの下書き(ページのタイトル・説明・写真の説明)を 1 つ作る。下書きは返すだけで、ページは変えない(欄に入れるのは画面側)。
 * 守り方は aiSuggest と同じ: 編集の権限 → AI が使える設定か → 今月の上限 → 画面から来た内容は保存のときと同じ検査(normalizeLpDoc)を通す。
 * 回数と記録は、答えが返ってきて欄に入れられる形になったときだけ(AI を呼ばなかったとき・失敗のときは数えない)。
 * 記録(lp.ai_draft)にはページの文章も返ってきた文も入れない(ページ・欄の種類・文字数・提供元・モデルだけ)
 */
export async function aiDraft(pageId: number, input: { doc: unknown; target: unknown }): Promise<AiDraftResult> {
  try {
    await requireLpEdit();
    const ai = await lpHost.ai.status();
    if (!ai.ready) return { error: "AI は使えない設定です（設定 → AI 連携）" };
    if (ai.remaining === 0) return { error: "今月の AI の上限に達しました。翌月から使えます", remaining: 0 };

    const target = toTarget(input.target);
    if (!target) return { error: "下書きを作る欄を読み取れませんでした" };
    // 画面から来た内容は信用せず、保存のときと同じ検査を通す。欄の場所は、そのページに本当にある(表示されている)写真の欄だけ
    const doc = normalizeLpDoc(input.doc);
    const [page, data] = await Promise.all([getLpPage(pageId), lpHost.data.load({ live: false })]);
    if (!page) return { error: "この LP は削除されています" };

    const built = buildDraftPrompt({ doc, target, shopName: data.shop.name, pageTitle: page.title });
    if (!built.ok) return { error: REFUSAL_MESSAGE[built.reason] }; // AI を呼ばない・数えない

    const answer = await lpHost.ai.generate({
      system: draftSystem(await lpHost.ai.persona(), target.kind),
      prompt: built.prompt,
      schema: draftAnswer,
      schemaName: "lp_seo_draft",
    });
    const text = cleanDraft(target.kind, answer?.text);
    if (!text) return { error: DRAFT_MESSAGES.empty };

    await lpHost.audit.record("lp.ai_draft", {
      pageId,
      details: { field: target.kind, chars: Array.from(text).length, provider: ai.provider, model: ai.model },
    });
    return { ok: true, text, remaining: ai.remaining === null ? null : ai.remaining - 1 };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "AI に問い合わせできませんでした" };
  }
}
