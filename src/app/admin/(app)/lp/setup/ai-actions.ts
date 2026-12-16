"use server";

import { revalidatePath } from "next/cache";
import { lpHost } from "@/lp/host/server";
import { getLpPage, saveSetupDraft, type LpPage } from "@/lp/server/store";
import { buildTemplateDoc, getTemplate, mycrmHint, withMycrm } from "@/lp/templates";
import { availableSectionTypes, type LpDoc } from "@/lp/core/doc";
import { carryPhotos, galleryPhotos } from "@/lp/core/setup";
import {
  applySetupAnswer,
  buildMaterial,
  isRunMark,
  SETUP_AI_SCHEMA_NAME,
  SETUP_AI_TIMEOUT_MS,
  SETUP_POSTS_MAX,
  SETUP_POST_TEXT_MAX,
  setupAiPrompt,
  setupAiSystem,
  type SetupAiAnswer,
  type SetupMaterial,
} from "@/lp/core/setup-ai";
import { setupAiAnswerSchema } from "@/lp/sections/setup-ai-schema";
import { invalidateLpInAction } from "@/lp/server/cache";
import { editDeniedReason, lpAccess } from "@/lp/server/guards";
import { checkProof, makeProof, proofKeyReady, runMarkOf } from "./ai-proof";

// かんたん開設の AI(P11b)のサーバーの操作。画面は「AI に聞く(askSetupAi。答えを返すだけで、ページは書かない)」→
// 「答えを当てはめて、1 回だけ書く(applySetupAi)」の順に呼ぶ。「やめる」・90 秒・失敗のときは、2 つ目を呼ばない = ページは変わらない。
// どちらも、最初に「編集できる人か」「AI が使えるか」を確かめ、ページの ID・目印・updated_at は、サーバーで読み直して確かめる。
// ブラウザから来る値(貼った文章・投稿の ID・AI の答え)は信用しない: 投稿の ID はサーバーで確かめて文章をサーバーで読み、答えは形と中身を検査し直す。
// 失敗の理由は、決まった種類だけを返す(AI や通信の生のエラー文は、画面にもログにも出さない)

/** 失敗の種類。画面は、これで 5 つの失敗の画面(と、ページの食い違いなど)を出し分ける */
export type SetupAiFail =
  | "comm" // 通信・時間切れ・一時的な不具合・その他
  | "limit" // 今月の回数を使い切った
  | "off" // AI が使えない設定
  | "empty" // 答えは来たが、使える内容が 0
  | "posts" // Instagram の投稿を読めなかった
  | "shape" // 答えの形が壊れていた
  | "conflict" // 別の画面でページが変わった
  | "missing"
  | "notSetup"
  | "denied";

export type SetupAiAsked = { ok: true; answer: SetupAiAnswer; proof: string; run: string; filled: number; emptied: number; remaining: number | null } | { fail: SetupAiFail; message?: string };
export type SetupAiApplied = { ok: true; updatedAt: string; filled: number; emptied: number } | { fail: SetupAiFail; message?: string };
export type SetupAiInput = { base: string; paste: string; postIds: string[] };
export type SetupAiChecked = { ok: true; saved: boolean } | { fail: SetupAiFail; message?: string };

function refresh() {
  invalidateLpInAction();
  revalidatePath("/", "layout");
}

/** 書けたあとの、記録とキャッシュの更新。失敗しても投げない(ページは書けている)。ログには種類だけ(文章は出さない) */
async function afterSave(pageId: number, title: string, setup: "ai" | "sample"): Promise<void> {
  try {
    await lpHost.audit.record("lp.update", { pageId, details: { title, setup } });
  } catch {
    console.error("lp setup: audit record failed after save");
  }
  try {
    refresh();
  } catch {
    console.error("lp setup: cache refresh failed after save");
  }
}

/** AiError(src/lib)の種類を、lp の中から読む(src/lp は src/lib を import できない) */
function failOf(e: unknown): SetupAiFail {
  const kind = (e as { kind?: unknown } | null)?.kind;
  if (kind === "shape") return "shape";
  if (kind === "setting") return "off";
  return "comm";
}

/** ページを読み、目印と updated_at を確かめる。外れていれば失敗の種類を返す */
async function loadPage(pageId: number, base: unknown): Promise<LpPage | { fail: SetupAiFail }> {
  const page = Number.isInteger(pageId) && pageId > 0 ? await getLpPage(pageId) : null;
  if (!page) return { fail: "missing" };
  if (!page.setup) return { fail: "notSetup" };
  if (typeof base !== "string" || base !== page.updatedAt) return { fail: "conflict" };
  return page;
}

/**
 * 材料を、サーバーで作り直す。投稿は、ID を重ねず 6 件までにして、取り込み済みの投稿の文章だけをサーバーが読む
 * (取り込み済みに無い ID・接続が無いときは、読めなかったとして "posts")
 */
const postIdsOf = (input: SetupAiInput): string[] =>
  [...new Set((Array.isArray(input.postIds) ? input.postIds : []).filter((x): x is string => typeof x === "string" && x.length > 0 && x.length <= 200))].slice(0, SETUP_POSTS_MAX);

async function loadMaterial(input: SetupAiInput): Promise<SetupMaterial | { fail: "posts" }> {
  const ids = postIdsOf(input);
  const [data, posts] = await Promise.all([
    lpHost.data.load({ live: false }),
    ids.length ? lpHost.data.instagramCaptions(ids, SETUP_POST_TEXT_MAX).catch(() => null) : Promise.resolve([]),
  ]);
  if (!posts || posts.length !== ids.length) return { fail: "posts" };
  return buildMaterial({ paste: typeof input.paste === "string" ? input.paste : "", posts, shop: data.shop, menus: data.menus });
}

/** いまの見本から、下書きを作り直す(写真は carryPhotos で移す)。見本が無くなっていれば null */
async function freshDoc(page: LpPage): Promise<LpDoc | null> {
  const template = getTemplate(page.draft.sample?.template ?? "");
  if (!template) return null;
  const fresh = buildTemplateDoc(withMycrm(template, mycrmHint(await lpHost.data.load({ live: false }))), undefined, availableSectionTypes((await lpHost.features()).sources));
  return carryPhotos(fresh, galleryPhotos(page.draft)).doc;
}

/**
 * AI に聞く。答えを返すだけで、ページは書かない(使った回数の記録だけは残す)。
 * 答えが形の検査を通ったときだけ、回数の記録(lp.ai_setup)を 1 回残す。記録には、貼った文章・投稿の文章・AI の答えは入れない
 */
export async function askSetupAi(pageId: number, input: SetupAiInput): Promise<SetupAiAsked> {
  try {
    const denied = editDeniedReason(await lpAccess());
    if (denied) return { fail: "denied", message: denied };
    const ai = await lpHost.ai.status();
    if (!ai.ready) return { fail: "off" };
    if (ai.remaining === 0) return { fail: "limit" };
    // 答えの証明を作れないなら、AI に聞かない(回数だけ減って、書けない、を作らない)
    if (!(await proofKeyReady())) return { fail: "comm" };
    const page = await loadPage(pageId, input?.base);
    if ("fail" in page) return page;
    const doc = await freshDoc(page);
    if (!doc) return { fail: "shape" };
    const material = await loadMaterial(input);
    if ("fail" in material) return material;

    const startedAt = Date.now();
    let answer: SetupAiAnswer;
    try {
      answer = await lpHost.ai.generate({
        system: setupAiSystem(await lpHost.ai.persona()),
        prompt: setupAiPrompt({ doc, material, pageTitle: page.title }),
        schema: setupAiAnswerSchema,
        schemaName: SETUP_AI_SCHEMA_NAME,
        timeoutMs: SETUP_AI_TIMEOUT_MS,
      });
    } catch (e) {
      return { fail: failOf(e) };
    }

    const parsed = setupAiAnswerSchema.safeParse(answer);
    if (!parsed.success) return { fail: "shape" };
    answer = parsed.data;
    const result = applySetupAnswer(doc, answer, material);
    await lpHost.audit.record("lp.ai_setup", {
      pageId,
      details: {
        title: page.title,
        pasteChars: Array.from(material.paste).length,
        posts: material.posts.length,
        filled: result.filled,
        emptied: result.emptiedCount,
        provider: ai.provider,
        model: ai.model,
      },
    });
    if (result.filled === 0) return { fail: "empty" };
    const proof = await makeProof({ pageId, base: page.updatedAt, paste: material.paste, postIds: postIdsOf(input), answer }, startedAt);
    return { ok: true, answer, proof, run: runMarkOf(proof), filled: result.filled, emptied: result.emptiedCount, remaining: ai.remaining === null ? null : ai.remaining - 1 };
  } catch {
    return { fail: "comm" };
  }
}

/**
 * 答えを当てはめて、1 回だけ書く。もう一度、権限・AI の設定・ページ・目印・updated_at・材料・答えの検査を、サーバーで行う
 * (今月の残り回数は見ない: 答えはもう 1 回分として数えてある)。見本からの作り直しなので、前の AI の文は残らない
 */
export async function applySetupAi(pageId: number, input: SetupAiInput & { answer: unknown; proof: unknown }): Promise<SetupAiApplied> {
  try {
    const denied = editDeniedReason(await lpAccess());
    if (denied) return { fail: "denied", message: denied };
    const ai = await lpHost.ai.status();
    if (!ai.ready) return { fail: "off" };
    const page = await loadPage(pageId, input?.base);
    if ("fail" in page) return page;
    const parsed = setupAiAnswerSchema.safeParse(input.answer);
    if (!parsed.success) return { fail: "shape" };
    const doc = await freshDoc(page);
    if (!doc) return { fail: "shape" };
    const material = await loadMaterial(input);
    if ("fail" in material) return material;
    // この答えは、サーバーが、このページ・この材料に対して、80 秒以内に作ったものか。違えば書かない(ask を通っていない答えは、ここで止まる)
    const proof = await checkProof(input.proof, { pageId, base: page.updatedAt, paste: material.paste, postIds: postIdsOf(input), answer: parsed.data }, Date.now());
    if (proof === "shape") return { fail: "shape" };
    if (proof === "late") return { fail: "comm" };

    const result = applySetupAnswer(doc, parsed.data, material);
    if (result.filled === 0) return { fail: "empty" };
    // 回の印は、確かめた証明から作る(askSetupAi が返したものと同じ)。目印に入れて保存する
    const saved = await saveSetupDraft(pageId, result.doc, page.updatedAt, { ai: { ...result.ai, run: runMarkOf(String(input.proof)) } });
    if (saved === "conflict") return { fail: "conflict" };
    if (saved === "missing") return { fail: "missing" };
    if (saved === "notSetup") return { fail: "notSetup" };
    // ページはもう書けている。記録・キャッシュの更新が失敗しても、「失敗」とは返さない(画面が、書けているのに失敗と見せない)
    await afterSave(pageId, page.title, "ai");
    return { ok: true, updatedAt: saved, filled: result.filled, emptied: result.emptiedCount };
  } catch {
    return { fail: "comm" };
  }
}

/**
 * 「見本の文のまま作る」。AI の下書きが入っているページだけ、見本から作り直して目印を外す(写真は残す)。AI の目印が無ければ、何も書かない
 */
export async function resetSetupToSample(pageId: number, base: string): Promise<{ ok: true; updatedAt: string } | { fail: SetupAiFail; message?: string }> {
  try {
    const denied = editDeniedReason(await lpAccess());
    if (denied) return { fail: "denied", message: denied };
    const page = await loadPage(pageId, base);
    if ("fail" in page) return page;
    if (!page.setupAi) return { ok: true, updatedAt: page.updatedAt };
    const doc = await freshDoc(page);
    if (!doc) return { fail: "shape" };
    const saved = await saveSetupDraft(pageId, doc, page.updatedAt);
    if (saved === "conflict") return { fail: "conflict" };
    if (saved === "missing") return { fail: "missing" };
    if (saved === "notSetup") return { fail: "notSetup" };
    await afterSave(pageId, page.title, "sample");
    return { ok: true, updatedAt: saved };
  } catch {
    return { fail: "comm" };
  }
}

/**
 * 「保存できたか」を読むだけの確認(何も書かない)。画面が 90 秒で待つのをやめるときに、書き込みの返事が来ていなければ使う。
 * 保存できた = ページの updated_at が、AI に聞く前の値から変わっていて、AI の下書きの目印が付いていて、目印の「回の印」が、今回聞いたときに受け取った run と同じ。
 * run が無い・形が違う・目印に run が無い(この確かめより前の下書き)は、保存できたと言わない。別の画面での写真の追加・外す・別の回の下書きの保存では、保存できたと言わない
 */
export async function checkSetupApplied(pageId: number, base: string, run: string): Promise<SetupAiChecked> {
  try {
    const denied = editDeniedReason(await lpAccess());
    if (denied) return { fail: "denied", message: denied };
    const page = Number.isInteger(pageId) && pageId > 0 ? await getLpPage(pageId) : null;
    if (!page) return { fail: "missing" };
    const mine = isRunMark(run) && page.setupAi?.run === run;
    return { ok: true, saved: typeof base === "string" && base !== "" && page.updatedAt !== base && !!page.setupAi && mine };
  } catch {
    return { fail: "comm" };
  }
}
