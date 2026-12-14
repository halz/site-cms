import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";
import { lpHost } from "@/lp/host/server";
import { SETUP_GIVEUP_MS, type SetupAiAnswer } from "@/lp/core/setup-ai";

// かんたん開設の AI の「答えの証明」。
// 画面は、AI に聞く(ask)→ 答えを当てはめて書く(apply)の 2 回に分けて呼ぶ。apply に、作り物の答えが直接送られても書かないように、
// ask が「このページ・この材料・この答えを、サーバーが、この時刻に作った」という印(署名つき)を返し、apply はそれを確かめてから書く。
// 鍵は、管理画面のセッションと同じ SESSION_SECRET(用途の名前を付けて分ける。新しい環境変数は増やさない)。
// 1 回しか使えない: 印は updated_at に結びついていて、書くと updated_at が変わるので、2 回目は "conflict" になる。

/** 証明の有効な長さ。ask が始まってから apply が来るまで。画面が待つのをやめる 90 秒より短く(テストで固定する) */
export const SETUP_PROOF_MAX_AGE_MS = 80_000;
// 時計のずれを許す幅(未来の印は通さない)
const CLOCK_SKEW_MS = 5_000;
const PURPOSE = "lp-setup-ai-proof-v1";

export type ProofBinding = { pageId: number; base: string; paste: string; postIds: readonly string[]; answer: SetupAiAnswer };
export type ProofCheck = "ok" | "shape" | "late";

const sha = (v: unknown) => createHash("sha256").update(JSON.stringify(v)).digest("hex");

/** 答えの標準の形(欄の順・余分な欄を揃える): セクション → [n, 欄 → [場所, 文字, 出どころ]] */
const canonicalAnswer = (a: SetupAiAnswer) => a.sections.map((s) => [s.n, s.fields.map((f) => [f.path, f.value, f.source ?? null])]);

const digestOf = (b: ProofBinding) => sha([b.pageId, b.base, sha([b.paste, [...b.postIds]]), sha(canonicalAnswer(b.answer))]);

const RUN_PREFIX = "lp-setup-ai-run-v1:";
/** 「回の印」: 証明から作る、短い決まった形の文字(SHA-256 の先頭 32 文字の 16 進)。証明・鍵・材料は入らない。保存する AI の目印に入れ、「保存できたか」の確かめが、今回の保存だけを見分けるのに使う */
export const runMarkOf = (proof: string): string => createHash("sha256").update(`${RUN_PREFIX}${proof}`).digest("hex").slice(0, 32);

/** 署名の鍵が使えるか(使えなければ、AI に聞く前に断る = 使った回数だけ減って、書けない、を作らない) */
export async function proofKeyReady(): Promise<boolean> {
  try {
    await lpHost.auth.sign(PURPOSE, "ready");
    return true;
  } catch {
    return false;
  }
}

export async function makeProof(b: ProofBinding, startedAt: number): Promise<string> {
  return `${startedAt}.${await lpHost.auth.sign(PURPOSE, `${startedAt}:${digestOf(b)}`)}`;
}

export async function checkProof(proof: unknown, b: ProofBinding, now: number): Promise<ProofCheck> {
  if (typeof proof !== "string" || proof.length > 200) return "shape";
  const m = /^(\d{10,16})\.([A-Za-z0-9_-]{20,100})$/.exec(proof);
  if (!m) return "shape";
  let expected: string;
  try {
    expected = await lpHost.auth.sign(PURPOSE, `${m[1]}:${digestOf(b)}`);
  } catch {
    return "shape";
  }
  const a = Buffer.from(m[2]);
  const e = Buffer.from(expected);
  if (a.length !== e.length || !timingSafeEqual(a, e)) return "shape";
  const elapsed = now - Number(m[1]);
  if (elapsed < -CLOCK_SKEW_MS) return "shape";
  return elapsed > SETUP_PROOF_MAX_AGE_MS ? "late" : "ok";
}

// 画面が待つのをやめる時刻より、証明の期限が先に来ること(その後に届いた書き込みは、画面がすでに「失敗」と見せているので、書かない)
if (SETUP_PROOF_MAX_AGE_MS >= SETUP_GIVEUP_MS) throw new Error("SETUP_PROOF_MAX_AGE_MS must be shorter than SETUP_GIVEUP_MS");
