import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@/db/client";
import { settings } from "@/db/schema";

// テスト用の偽の AI(ブラウザテストと手元の確認が、本物の AI へ通信しないための差し替え)。
//
// 有効になる条件は、サーバーを起動するときの環境変数 LP_AI_FAKE=1 だけ(scripts/browser-test/run.mts がテスト用のサーバーにだけ渡す)。
//   - URL・Cookie・ヘッダー・画面の入力・DB の値からは有効にできない(環境変数が無ければ、下の「答えの指定」の行は読みもしない)
//   - Vercel の上(環境変数 VERCEL / VERCEL_ENV がある)では、LP_AI_FAKE があっても有効にしない
//   - 試用サイト・本番の設定(vercel.json・環境変数・.env の例)には足さない
// 有効なときだけ、答えの指定(設定テーブルの "lp-ai-fake" の行。画面からは書けない。テストが直接書く)に従って答える。
// 渡された文(prompt)は "lp-ai-fake-last" の行に残す(テストが「何を渡したか」を確かめるため。有効なときだけ)

export const FAKE_AI_KEY = "lp-ai-fake";
export const FAKE_AI_LAST_KEY = "lp-ai-fake-last";
/** 偽の AI が答える欄(下書き)の名前。ほかの問い合わせには答えない */
export const FAKE_AI_SCHEMA = "lp_seo_draft";

/** 答えの指定。answer = 返す文 / fail = 失敗にする(文面は message) / hold = 「待つ」(指定が hold でなくなるまで、答えない) */
export type FakeAiPlan = { mode: "answer"; text: string } | { mode: "fail"; message: string } | { mode: "hold"; text: string };
const DEFAULT_PLAN: FakeAiPlan = { mode: "answer", text: "テスト用の下書きです" };

/** 偽の AI を使うか。環境変数だけで決める(純関数。テストで env を渡して確かめる) */
export function isFakeAiEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return env.LP_AI_FAKE === "1" && !env.VERCEL && !env.VERCEL_ENV;
}

async function readRow(key: string): Promise<unknown> {
  return (await db.query.settings.findFirst({ where: eq(settings.key, key) }))?.value;
}

function toPlan(v: unknown): FakeAiPlan {
  const o = v && typeof v === "object" ? (v as Record<string, unknown>) : {};
  if (o.mode === "fail") return { mode: "fail", message: typeof o.message === "string" ? o.message : "AI に問い合わせできませんでした(テスト)" };
  if (o.mode === "hold") return { mode: "hold", text: typeof o.text === "string" ? o.text : DEFAULT_PLAN.mode === "answer" ? DEFAULT_PLAN.text : "" };
  if (o.mode === "answer" && typeof o.text === "string") return { mode: "answer", text: o.text };
  return DEFAULT_PLAN;
}

/** 偽の答え({ text })。指定が hold の間は、指定が変わるまで待つ(最長 30 秒。テストは画面の状態で「待っている」ことを確かめ、指定を変えて進める) */
export async function fakeAiGenerate(input: { prompt: string; schemaName: string }): Promise<{ text: string }> {
  if (input.schemaName !== FAKE_AI_SCHEMA) throw new Error("テスト用の AI は、タイトル・説明・写真の説明の下書きだけに答えます");
  await db.insert(settings).values({ key: FAKE_AI_LAST_KEY, value: { prompt: input.prompt } }).onConflictDoUpdate({ target: settings.key, set: { value: { prompt: input.prompt } } });
  let plan = toPlan(await readRow(FAKE_AI_KEY));
  for (let i = 0; plan.mode === "hold" && i < 300; i++) {
    await new Promise((r) => setTimeout(r, 100));
    plan = toPlan(await readRow(FAKE_AI_KEY));
  }
  if (plan.mode === "fail") throw new Error(plan.message);
  if (plan.mode === "hold") throw new Error("テスト用の AI が答えを待ちきれませんでした");
  return { text: plan.text };
}
