// かんたん開設の AI のサーバーの操作(askSetupAi / applySetupAi / resetSetupToSample / checkSetupApplied)のテスト。
// 本物の操作・保存(一時ファイルの SQLite にマイグレーションを流したもの)・答えの証明を通す。差し替えるのは、ログイン・Next.js の再読み込み・AI の返事(作り物)だけ。
// 外部(AI・Google・SNS)には出ない: AI は、このテストの中の作り物
import { rmSync } from "node:fs";
import path from "node:path";
import { migrate } from "drizzle-orm/libsql/migrator";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { lpFeatures } from "@/lp/host/features";
import type { LpAccess } from "@/lp/core/ports";
import { SETUP_GIVEUP_MS, type SetupAiAnswer } from "@/lp/core/setup-ai";

const state = vi.hoisted(() => ({
  access: { enabled: true, edit: true, publish: true, view: true } as LpAccess,
  remaining: 3 as number | null,
  ready: true,
  answer: null as unknown,
  auditThrowsOn: null as string | null,
  refreshThrows: false,
}));
const audit = vi.hoisted(() => vi.fn(async (_action: string, _info?: unknown) => {}));
const generate = vi.hoisted(() => vi.fn(async () => state.answer));
const errors = vi.hoisted(() => vi.fn());
const TEST_KEY = "test-only-dummy-signing-key-0123456789";
vi.hoisted(() => {
  process.env.TURSO_DATABASE_URL = `file:${process.env.TMPDIR ?? "/tmp"}/ai-actions-${process.pid}-${Date.now()}.db`;
  process.env.SESSION_SECRET = "test-only-dummy-signing-key-0123456789";
});

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({
  updateTag: () => {
    if (state.refreshThrows) throw new Error("cache down");
  },
  revalidatePath: () => {
    if (state.refreshThrows) throw new Error("cache down");
  },
  revalidateTag: () => {},
  unstable_cache: (fn: unknown) => fn,
}));
vi.mock("@/lp/host/server", () => ({
  lpHost: {
    auth: { access: async () => state.access, actor: async () => "test", sign: async (purpose: string, data: string) => (await import("@/lib/session")).signForPurpose(purpose, data) },
    audit: {
      record: async (action: string, info?: unknown) => {
        await audit(action, info);
        if (state.auditThrowsOn === action) throw new Error("audit down");
      },
    },
    features: lpFeatures,
    ai: { status: async () => ({ ready: state.ready, remaining: state.remaining, provider: "fake", model: "fake" }), generate, persona: async () => "日本の美容室" },
    data: {
      load: async () => ({ shop: { name: "", phone: "", address: "", openMin: 0, closeMin: 0, closedWeekdays: [] }, menus: [] }),
      instagramCaptions: async () => [],
    },
  },
}));

let db: typeof import("@/db/client").db;
let store: typeof import("@/lp/server/store");
let actions: typeof import("../ai-actions");
let proofMod: typeof import("../ai-proof");
let core: typeof import("@/lp/core/setup-ai");
let n = 0;

beforeAll(async () => {
  ({ db } = await import("@/db/client"));
  await migrate(db, { migrationsFolder: path.resolve(__dirname, "../../../../../../../drizzle") });
  store = await import("@/lp/server/store");
  actions = await import("../ai-actions");
  proofMod = await import("../ai-proof");
  core = await import("@/lp/core/setup-ai");
  vi.spyOn(console, "error").mockImplementation(errors);
});
afterAll(() => {
  const file = process.env.TURSO_DATABASE_URL?.replace(/^file:/, "");
  if (file) for (const f of [file, `${file}-wal`, `${file}-shm`]) rmSync(f, { force: true });
});
beforeEach(() => {
  state.access = { enabled: true, edit: true, publish: true, view: true };
  state.remaining = 3;
  state.ready = true;
  state.auditThrowsOn = null;
  state.refreshThrows = false;
  process.env.SESSION_SECRET = TEST_KEY;
  audit.mockClear();
  generate.mockClear();
  errors.mockClear();
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.spyOn(console, "error").mockImplementation(errors);
});

const PASTE = "やさしい時間を過ごせる美容室です。完全予約制。";
async function newPage() {
  const { buildTemplateDoc, getTemplate } = await import("@/lp/templates");
  const { availableSectionTypes } = await import("@/lp/core/doc");
  const draft = buildTemplateDoc(getTemplate("salon-luxe")!, undefined, availableSectionTypes(lpFeatures().sources));
  const id = await store.createSetupPage({ title: "テスト", slug: `ai-actions-${++n}`, draft });
  if (typeof id !== "number") throw new Error("slug");
  const page = (await store.getLpPage(id))!;
  const concept = core.askableFields(page.draft).find((s) => s.type === "concept")!;
  state.answer = { sections: [{ n: concept.n, fields: [{ path: "heading", value: "やさしい時間を", source: "paste" }] }] } satisfies SetupAiAnswer;
  return page;
}
const input = (base: string, paste = PASTE) => ({ base, paste, postIds: [] as string[] });
type Asked = Extract<Awaited<ReturnType<typeof actions.askSetupAi>>, { ok: true }>;
async function ask(page: { id: number; updatedAt: string }, paste = PASTE): Promise<Asked> {
  const r = await actions.askSetupAi(page.id, input(page.updatedAt, paste));
  if (!("ok" in r)) throw new Error(`ask failed: ${r.fail}`);
  return r;
}
const reload = async (id: number) => (await store.getLpPage(id))!;

describe("答えの証明(R2): ask を通っていない答えは書かない", () => {
  it("ask → apply は書ける。出どころの印が付く", async () => {
    const page = await newPage();
    const a = await ask(page);
    const r = await actions.applySetupAi(page.id, { ...input(page.updatedAt), answer: a.answer, proof: a.proof });
    expect(r).toMatchObject({ ok: true });
    const after = await reload(page.id);
    expect(after.updatedAt).not.toBe(page.updatedAt);
    expect(after.setupAi).not.toBeNull();
  });

  it("証明が無い・壊れている・別の型: 今月の残りが 0 でも、答えを直接送っても、書かない(shape)", async () => {
    const page = await newPage();
    state.remaining = 0;
    for (const proof of [undefined, null, 0, "", "x", "123.abc", "1".repeat(300), { a: 1 }, `${Date.now()}.${"A".repeat(43)}`]) {
      const r = await actions.applySetupAi(page.id, { ...input(page.updatedAt), answer: state.answer, proof });
      expect(r, String(proof)).toEqual({ fail: "shape" });
      expect((await reload(page.id)).updatedAt).toBe(page.updatedAt);
    }
    expect(generate).not.toHaveBeenCalled();
  });

  it("答えを書き換えたら通らない(1 文字でも)。材料(貼り付け・投稿)を変えても、別のページの証明でも通らない", async () => {
    const page = await newPage();
    const other = await newPage();
    const a = await ask(page);
    const otherAsk = await ask(other);
    const edited = structuredClone(a.answer);
    edited.sections[0].fields[0].value += "!";
    const cases: [string, Parameters<typeof actions.applySetupAi>[1]][] = [
      ["答え", { ...input(page.updatedAt), answer: edited, proof: a.proof }],
      ["貼り付け", { ...input(page.updatedAt, `${PASTE} `), answer: a.answer, proof: a.proof }],
      ["投稿", { ...input(page.updatedAt), postIds: ["p1"], answer: a.answer, proof: a.proof }],
      ["別のページの証明", { ...input(page.updatedAt), answer: a.answer, proof: otherAsk.proof }],
    ];
    for (const [label, body] of cases) {
      const r = await actions.applySetupAi(page.id, body);
      expect("fail" in r ? r.fail : "ok", label).toMatch(/^(shape|posts)$/);
      expect((await reload(page.id)).updatedAt, label).toBe(page.updatedAt);
    }
  });

  it("証明は 1 回だけ: 同じ証明で 2 回目は、ページが変わっているので書かない(conflict)", async () => {
    const page = await newPage();
    const a = await ask(page);
    const body = { ...input(page.updatedAt), answer: a.answer, proof: a.proof };
    expect(await actions.applySetupAi(page.id, body)).toMatchObject({ ok: true });
    const saved = await reload(page.id);
    expect(await actions.applySetupAi(page.id, body)).toEqual({ fail: "conflict" });
    expect((await reload(page.id)).updatedAt).toBe(saved.updatedAt);
  });

  it("期限: ask の開始から 79 秒までは書ける。81 秒を過ぎたら書かない(comm)。未来の印は通らない", async () => {
    expect(proofMod.SETUP_PROOF_MAX_AGE_MS).toBe(80_000);
    expect(proofMod.SETUP_PROOF_MAX_AGE_MS).toBeLessThan(SETUP_GIVEUP_MS);

    const page = await newPage();
    const real = Date.now();
    const clock = vi.spyOn(Date, "now");
    clock.mockReturnValue(real);
    const a = await ask(page);
    const body = { ...input(page.updatedAt), answer: a.answer, proof: a.proof };

    clock.mockReturnValue(real + 81_000);
    expect(await actions.applySetupAi(page.id, body)).toEqual({ fail: "comm" });
    expect((await reload(page.id)).updatedAt).toBe(page.updatedAt);

    clock.mockReturnValue(real + 79_000);
    expect(await actions.applySetupAi(page.id, body)).toMatchObject({ ok: true });

    // 未来に作った印(時計のずれを超える)
    const page2 = await newPage();
    const a2 = await ask(page2);
    const future = await proofMod.makeProof({ pageId: page2.id, base: page2.updatedAt, paste: PASTE, postIds: [], answer: a2.answer }, real + 60_000);
    clock.mockReturnValue(real);
    expect(await actions.applySetupAi(page2.id, { ...input(page2.updatedAt), answer: a2.answer, proof: future })).toEqual({ fail: "shape" });
  });

  it("署名の鍵が使えないときは、AI に聞く前に断る(回数も記録も使わない)", async () => {
    const page = await newPage();
    delete process.env.SESSION_SECRET;
    expect(await actions.askSetupAi(page.id, input(page.updatedAt))).toEqual({ fail: "comm" });
    process.env.SESSION_SECRET = "short";
    expect(await actions.askSetupAi(page.id, input(page.updatedAt))).toEqual({ fail: "comm" });
    expect(generate).not.toHaveBeenCalled();
    expect(audit).not.toHaveBeenCalled();
  });

  it("証明に、鍵・材料・答えの文字は入っていない(時刻と署名だけ)", async () => {
    const page = await newPage();
    const a = await ask(page);
    expect(a.proof).toMatch(/^\d{13}\.[A-Za-z0-9_-]{43}$/);
    expect(a.proof).not.toContain(TEST_KEY);
  });
});

describe("書けたあとの失敗(R4): 記録・キャッシュが失敗しても、書けたページを「失敗」と返さない", () => {
  it("applySetupAi: 記録(lp.update)が失敗しても ok。ページは書けている。ログには文章を出さない", async () => {
    const page = await newPage();
    const a = await ask(page);
    state.auditThrowsOn = "lp.update";
    const r = await actions.applySetupAi(page.id, { ...input(page.updatedAt), answer: a.answer, proof: a.proof });
    expect(r).toMatchObject({ ok: true, updatedAt: expect.any(String) });
    const after = await reload(page.id);
    expect("ok" in r && r.updatedAt).toBe(after.updatedAt);
    expect(after.setupAi).not.toBeNull();
    expect(errors).toHaveBeenCalled();
    expect(JSON.stringify(errors.mock.calls)).not.toContain(PASTE);
  });
  it("applySetupAi: キャッシュの更新が失敗しても ok", async () => {
    const page = await newPage();
    const a = await ask(page);
    state.refreshThrows = true;
    const r = await actions.applySetupAi(page.id, { ...input(page.updatedAt), answer: a.answer, proof: a.proof });
    expect(r).toMatchObject({ ok: true });
    expect((await reload(page.id)).setupAi).not.toBeNull();
  });
  it("resetSetupToSample: 記録・キャッシュが失敗しても ok。書けて、目印は外れる", async () => {
    const page = await newPage();
    const a = await ask(page);
    await actions.applySetupAi(page.id, { ...input(page.updatedAt), answer: a.answer, proof: a.proof });
    const made = await reload(page.id);
    state.auditThrowsOn = "lp.update";
    state.refreshThrows = true;
    const r = await actions.resetSetupToSample(page.id, made.updatedAt);
    expect(r).toMatchObject({ ok: true });
    const after = await reload(page.id);
    expect(after.setupAi).toBeNull();
    expect("ok" in r && r.updatedAt).toBe(after.updatedAt);
  });
  it("保存そのものが失敗する(ページの食い違い)ときは、これまで通り失敗を返す", async () => {
    const page = await newPage();
    const a = await ask(page);
    const r = await actions.applySetupAi(page.id, { ...input("2000-01-01T00:00:00.000Z"), answer: a.answer, proof: a.proof });
    expect(r).toEqual({ fail: "conflict" });
  });
});

describe("保存できたかの確かめ(R3): 読むだけ。今回の保存のときだけ「保存済み」", () => {
  const OTHER_RUN = "0123456789abcdef0123456789abcdef";
  it("書く前は false、書いたあとは true(updated_at が変わり、AI の目印に今回の run がある)。見本に戻すと false。何も書かない", async () => {
    const page = await newPage();
    const a = await ask(page);
    expect(await actions.checkSetupApplied(page.id, page.updatedAt, a.run)).toEqual({ ok: true, saved: false });
    await actions.applySetupAi(page.id, { ...input(page.updatedAt), answer: a.answer, proof: a.proof });
    const made = await reload(page.id);
    expect(await actions.checkSetupApplied(page.id, page.updatedAt, a.run)).toEqual({ ok: true, saved: true });
    expect(await actions.checkSetupApplied(page.id, made.updatedAt, a.run)).toEqual({ ok: true, saved: false });
    await actions.resetSetupToSample(page.id, made.updatedAt);
    expect(await actions.checkSetupApplied(page.id, page.updatedAt, a.run)).toEqual({ ok: true, saved: false });
    const calls = audit.mock.calls.length;
    await actions.checkSetupApplied(page.id, page.updatedAt, a.run);
    expect(audit.mock.calls.length).toBe(calls);
  });
  it("権限なし・ページなし・値が変: 書けたとは言わない", async () => {
    const page = await newPage();
    expect(await actions.checkSetupApplied(999_999, page.updatedAt, OTHER_RUN)).toEqual({ fail: "missing" });
    expect(await actions.checkSetupApplied(page.id, undefined as unknown as string, OTHER_RUN)).toEqual({ ok: true, saved: false });
    state.access = { enabled: true, edit: false, publish: false, view: true };
    expect(await actions.checkSetupApplied(page.id, page.updatedAt, OTHER_RUN)).toMatchObject({ fail: "denied" });
  });
  it("GET の窓口(Server Action の列に並ばない道): 同じ答えを JSON で返し、キャッシュしない", async () => {
    const { GET } = await import("../[id]/saved/route");
    const page = await newPage();
    const a = await ask(page);
    await actions.applySetupAi(page.id, { ...input(page.updatedAt), answer: a.answer, proof: a.proof });
    const url = (base: string, run: string = a.run) => new Request(`http://localhost/admin/lp/setup/${page.id}/saved?base=${encodeURIComponent(base)}&run=${encodeURIComponent(run)}`);
    const ctx = { params: Promise.resolve({ id: String(page.id) }) };
    const res = await GET(url(page.updatedAt), ctx);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.json()).toEqual({ ok: true, saved: true });
    expect(await (await GET(new Request(`http://localhost/admin/lp/setup/${page.id}/saved`), ctx)).json()).toEqual({ ok: true, saved: false }); // base が無ければ、書けたとは言わない
    expect(await (await GET(new Request(`http://localhost/admin/lp/setup/${page.id}/saved?base=${encodeURIComponent(page.updatedAt)}`), ctx)).json()).toEqual({ ok: true, saved: false }); // run が無ければ、書けたとは言わない
    expect(await (await GET(url(page.updatedAt, OTHER_RUN), ctx)).json()).toEqual({ ok: true, saved: false }); // 別の run
    expect(await (await GET(url(page.updatedAt), { params: Promise.resolve({ id: "x" }) })).json()).toEqual({ fail: "missing" });
  });

  // ---- カードの B の表 ----
  /** 別の画面が、AI の目印をそのままに写真を足した形の保存(setup/actions.ts の changePhotos と同じ: 目印は読み直して書き戻す) */
  async function otherScreenSaves(id: number) {
    const now = await reload(id);
    const r = await store.saveSetupDraft(id, now.draft, now.updatedAt, { ai: now.setupAi });
    if (typeof r !== "string" || r === "conflict" || r === "missing" || r === "notSetup") throw new Error(`save failed: ${String(r)}`);
    return r;
  }
  it("askSetupAi の run は、保存された目印の run と同じ(同じ証明からしか作れない)。形は 32 文字の 16 進", async () => {
    const page = await newPage();
    const a = await ask(page);
    expect(a.run).toMatch(/^[0-9a-f]{32}$/);
    expect(a.run).toBe(proofMod.runMarkOf(a.proof));
    await actions.applySetupAi(page.id, { ...input(page.updatedAt), answer: a.answer, proof: a.proof });
    expect((await reload(page.id)).setupAi?.run).toBe(a.run);
    const b = await ask(await reload(page.id));
    expect(b.run).not.toBe(a.run); // 別の問い合わせ = 別の run
  });
  it("B1 今回の保存が済んでいる → 保存済み", async () => {
    const page = await newPage();
    const a = await ask(page);
    await actions.applySetupAi(page.id, { ...input(page.updatedAt), answer: a.answer, proof: a.proof });
    expect(await actions.checkSetupApplied(page.id, page.updatedAt, a.run)).toEqual({ ok: true, saved: true });
  });
  it("B2 今回の保存が済み、そのあと別の画面が写真を足した(updated_at がさらに変わった) → 保存済み(目印の run は残る)", async () => {
    const page = await newPage();
    const a = await ask(page);
    await actions.applySetupAi(page.id, { ...input(page.updatedAt), answer: a.answer, proof: a.proof });
    const made = await reload(page.id);
    const later = await otherScreenSaves(page.id);
    expect(later).not.toBe(made.updatedAt);
    expect((await reload(page.id)).setupAi?.run).toBe(a.run);
    expect(await actions.checkSetupApplied(page.id, page.updatedAt, a.run)).toEqual({ ok: true, saved: true });
  });
  it("B3 今回の保存はまだ。前の回の AI の目印があり、別の画面が写真を足した → 保存済みとは言わない", async () => {
    const page = await newPage();
    const first = await ask(page);
    await actions.applySetupAi(page.id, { ...input(page.updatedAt), answer: first.answer, proof: first.proof });
    const afterFirst = await reload(page.id); // 前の回の目印(run = first.run)
    const second = await ask(afterFirst); // もう一度作る。今回の保存は、まだ書かれていない
    await otherScreenSaves(page.id); // 別の画面の保存で updated_at が変わる
    expect((await reload(page.id)).updatedAt).not.toBe(afterFirst.updatedAt);
    expect(await actions.checkSetupApplied(page.id, afterFirst.updatedAt, second.run)).toEqual({ ok: true, saved: false });
    // 前の回の run で聞けば、その保存は済んでいる(区別は run だけ)
    expect(await actions.checkSetupApplied(page.id, afterFirst.updatedAt, first.run)).toEqual({ ok: true, saved: true });
  });
  it("B3b 今回の保存はまだ。前の回の目印に run が無い(古い形) → 保存済みとは言わない", async () => {
    const page = await newPage();
    const base = await store.saveSetupDraft(page.id, page.draft, page.updatedAt, { ai: { sources: {}, emptied: [] } });
    if (typeof base !== "string" || ["conflict", "missing", "notSetup"].includes(base)) throw new Error("save");
    expect((await reload(page.id)).setupAi?.run).toBeUndefined();
    const a = await ask(await reload(page.id));
    expect(await actions.checkSetupApplied(page.id, page.updatedAt, a.run)).toEqual({ ok: true, saved: false });
  });
  it("B4 今回の保存はまだ。別の画面が、別の run の AI の保存をした → 保存済みとは言わない", async () => {
    const page = await newPage();
    const mine = await ask(page);
    const other = await ask(page);
    await actions.applySetupAi(page.id, { ...input(page.updatedAt), answer: other.answer, proof: other.proof }); // 別の画面の保存
    expect(await actions.checkSetupApplied(page.id, page.updatedAt, mine.run)).toEqual({ ok: true, saved: false });
    expect(await actions.checkSetupApplied(page.id, page.updatedAt, other.run)).toEqual({ ok: true, saved: true });
  });
  it("B5 別の画面が見本に戻した(目印なし) → 保存済みとは言わない", async () => {
    const page = await newPage();
    const a = await ask(page);
    await actions.applySetupAi(page.id, { ...input(page.updatedAt), answer: a.answer, proof: a.proof });
    const made = await reload(page.id);
    await actions.resetSetupToSample(page.id, made.updatedAt);
    expect((await reload(page.id)).setupAi).toBeNull();
    expect(await actions.checkSetupApplied(page.id, page.updatedAt, a.run)).toEqual({ ok: true, saved: false });
  });
  it("updated_at が変わっていない → 保存済みとは言わない", async () => {
    const page = await newPage();
    const a = await ask(page);
    await actions.applySetupAi(page.id, { ...input(page.updatedAt), answer: a.answer, proof: a.proof });
    const made = await reload(page.id);
    expect(await actions.checkSetupApplied(page.id, made.updatedAt, a.run)).toEqual({ ok: true, saved: false });
  });
  it("run が無い・壊れている・別の型 → 保存済みとは言わない(エラーにもしない)", async () => {
    const page = await newPage();
    const a = await ask(page);
    await actions.applySetupAi(page.id, { ...input(page.updatedAt), answer: a.answer, proof: a.proof });
    for (const run of [undefined, null, 0, "", "x", a.run.toUpperCase(), `${a.run}0`, a.run.slice(1), { a: 1 }]) {
      expect(await actions.checkSetupApplied(page.id, page.updatedAt, run as unknown as string), String(run)).toEqual({ ok: true, saved: false });
    }
  });
});
