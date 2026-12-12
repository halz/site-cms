"use server";

import { revalidatePath } from "next/cache";
import { lpHost } from "@/lp/host/server";
import { getLpPage, saveSetupDraft, type LpPage } from "@/lp/server/store";
import { buildTemplateDoc, getTemplate } from "@/lp/templates";
import { availableSectionTypes, type LpDoc } from "@/lp/core/doc";
import { carryPhotos, galleryPhotos } from "@/lp/core/setup";
import {
  applySetupAnswer,
  buildMaterial,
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

export type SetupAiAsked = { ok: true; answer: SetupAiAnswer; filled: number; emptied: number; remaining: number | null } | { fail: SetupAiFail; message?: string };
export type SetupAiApplied = { ok: true; updatedAt: string; filled: number; emptied: number } | { fail: SetupAiFail; message?: string };
export type SetupAiInput = { base: string; paste: string; postIds: string[] };

function refresh() {
  invalidateLpInAction();
  revalidatePath("/", "layout");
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
async function loadMaterial(input: SetupAiInput): Promise<SetupMaterial | { fail: "posts" }> {
  const ids = [...new Set((Array.isArray(input.postIds) ? input.postIds : []).filter((x): x is string => typeof x === "string" && x.length > 0 && x.length <= 200))].slice(0, SETUP_POSTS_MAX);
  const [data, posts] = await Promise.all([
    lpHost.data.load({ live: false }),
    ids.length ? lpHost.data.instagramCaptions(ids, SETUP_POST_TEXT_MAX).catch(() => null) : Promise.resolve([]),
  ]);
  if (!posts || posts.length !== ids.length) return { fail: "posts" };
  return buildMaterial({ paste: typeof input.paste === "string" ? input.paste : "", posts, shop: data.shop, menus: data.menus });
}

/** いまの見本から、下書きを作り直す(写真は carryPhotos で移す)。見本が無くなっていれば null */
function freshDoc(page: LpPage): LpDoc | null {
  const template = getTemplate(page.draft.sample?.template ?? "");
  if (!template) return null;
  const fresh = buildTemplateDoc(template, undefined, availableSectionTypes(lpHost.features().sources));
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
    const page = await loadPage(pageId, input?.base);
    if ("fail" in page) return page;
    const doc = freshDoc(page);
    if (!doc) return { fail: "shape" };
    const material = await loadMaterial(input);
    if ("fail" in material) return material;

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
    return { ok: true, answer, filled: result.filled, emptied: result.emptiedCount, remaining: ai.remaining === null ? null : ai.remaining - 1 };
  } catch {
    return { fail: "comm" };
  }
}

/**
 * 答えを当てはめて、1 回だけ書く。もう一度、権限・AI の設定・ページ・目印・updated_at・材料・答えの検査を、サーバーで行う
 * (今月の残り回数は見ない: 答えはもう 1 回分として数えてある)。見本からの作り直しなので、前の AI の文は残らない
 */
export async function applySetupAi(pageId: number, input: SetupAiInput & { answer: unknown }): Promise<SetupAiApplied> {
  try {
    const denied = editDeniedReason(await lpAccess());
    if (denied) return { fail: "denied", message: denied };
    const ai = await lpHost.ai.status();
    if (!ai.ready) return { fail: "off" };
    const page = await loadPage(pageId, input?.base);
    if ("fail" in page) return page;
    const parsed = setupAiAnswerSchema.safeParse(input.answer);
    if (!parsed.success) return { fail: "shape" };
    const doc = freshDoc(page);
    if (!doc) return { fail: "shape" };
    const material = await loadMaterial(input);
    if ("fail" in material) return material;

    const result = applySetupAnswer(doc, parsed.data, material);
    if (result.filled === 0) return { fail: "empty" };
    const saved = await saveSetupDraft(pageId, result.doc, page.updatedAt, { ai: result.ai });
    if (saved === "conflict") return { fail: "conflict" };
    if (saved === "missing") return { fail: "missing" };
    if (saved === "notSetup") return { fail: "notSetup" };
    await lpHost.audit.record("lp.update", { pageId, details: { title: page.title, setup: "ai" } });
    refresh();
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
    const doc = freshDoc(page);
    if (!doc) return { fail: "shape" };
    const saved = await saveSetupDraft(pageId, doc, page.updatedAt);
    if (saved === "conflict") return { fail: "conflict" };
    if (saved === "missing") return { fail: "missing" };
    if (saved === "notSetup") return { fail: "notSetup" };
    await lpHost.audit.record("lp.update", { pageId, details: { title: page.title, setup: "sample" } });
    refresh();
    return { ok: true, updatedAt: saved };
  } catch {
    return { fail: "comm" };
  }
}
