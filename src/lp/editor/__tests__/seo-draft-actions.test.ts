// 「AI で下書き」の Server Action(aiDraft)を、AI だけ差し替えて固定する。架空の店「ロタ珈琲」
//  ・編集できない人は使えない / AI が使えない設定・今月の上限のときは AI を呼ばない
//  ・そばの文が無い写真・隠したセクションの写真・無い写真の欄では、AI を呼ばず、数えない(記録も残さない)
//  ・成功したときだけ 1 回数える(記録 lp.ai_draft)。記録にページの文章・返ってきた文は入れない
//  ・画面から来た内容(doc)は保存のときと同じ検査を通す。AI へ渡す文に、写真の場所・隠したセクション・ほかのページが入らない
//  ・返ってきた文は、改行・タグの文字・上限を整えてから返す。空・失敗のときは欄を変えない
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { LpAccess } from "@/lp/core/ports";

const access: { value: LpAccess } = vi.hoisted(() => ({ value: { enabled: true, edit: true, publish: true, view: true } }));
const state = vi.hoisted(() => ({
  ai: { ready: true, remaining: 5 as number | null, provider: "fake", providerLabel: "Fake", model: "m" },
  answer: { text: "下書き" } as unknown,
  fail: null as string | null,
  page: { id: 7, title: "ホーム" } as { id: number; title: string } | null,
  calls: [] as { system: string; prompt: string; schemaName: string }[],
  records: [] as { action: string; pageId: number; details: Record<string, unknown> }[],
}));

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({ redirect: () => {} }));
vi.mock("@/lp/server/store", () => ({ getLpPage: async () => state.page }));
vi.mock("@/lp/host/server", () => ({
  lpHost: {
    auth: { access: async () => access.value },
    ai: {
      status: async () => state.ai,
      persona: async () => "親しみやすい口調",
      generate: async (i: { system: string; prompt: string; schemaName: string }) => {
        state.calls.push(i);
        if (state.fail) throw new Error(state.fail);
        return state.answer;
      },
    },
    data: { load: async () => ({ shop: { name: "ロタ珈琲" } }) },
    audit: { record: async (action: string, o: { pageId: number; details: Record<string, unknown> }) => void state.records.push({ action, pageId: o.pageId, details: o.details }) },
  },
}));

import { aiDraft } from "../seo-draft-actions";

const SECRET_URL = "/uploads/secret-file-name-9137.jpg";
const doc = (over: Record<string, unknown> = {}, hidden = false) => ({
  meta: { title: "", description: "" },
  sections: [
    { id: "h1", type: "hero", props: { title: "深煎りの一杯を、ゆっくりと。", lead: "自家焙煎の小さな喫茶店です。" } },
    { id: "g1", type: "gallery", hidden, props: { heading: "店内の様子", lead: "", images: [{ src: SECRET_URL, caption: "窓際の席", alt: "" }, { src: "/uploads/b.jpg", caption: "", alt: "" }], ...over } },
    { id: "hid", type: "concept", hidden: true, props: { heading: "HIDDEN_HEADING_NEVER_SENT", body: "HIDDEN_BODY_NEVER_SENT" } },
  ],
});
const ALT1 = { kind: "alt", sectionId: "g1", altPath: "images.0.alt" };

beforeEach(() => {
  access.value = { enabled: true, edit: true, publish: true, view: true };
  state.ai = { ready: true, remaining: 5, provider: "fake", providerLabel: "Fake", model: "m" };
  state.answer = { text: "窓際の席の写真" };
  state.fail = null;
  state.page = { id: 7, title: "ホーム" };
  state.calls.length = 0;
  state.records.length = 0;
});

describe("aiDraft", () => {
  it("成功: 下書きを返し、今月の残りを 1 減らし、記録(lp.ai_draft)を 1 つ残す。記録に文章は入らない", async () => {
    const r = await aiDraft(7, { doc: doc(), target: ALT1 });
    expect(r).toEqual({ ok: true, text: "窓際の席の写真", remaining: 4 });
    expect(state.calls).toHaveLength(1);
    expect(state.calls[0].schemaName).toBe("lp_seo_draft");
    expect(state.records).toEqual([{ action: "lp.ai_draft", pageId: 7, details: { field: "alt", chars: 7, provider: "fake", model: "m" } }]);
    const logged = JSON.stringify(state.records);
    expect(logged).not.toContain("窓際の席の写真");
    expect(logged).not.toContain("深煎り");
  });
  it("上限なし(remaining が null)のときは null のまま", async () => {
    state.ai.remaining = null;
    expect(await aiDraft(7, { doc: doc(), target: { kind: "title" } })).toMatchObject({ ok: true, remaining: null });
  });
  it("編集できない人は使えない(AI を呼ばず、記録も残らない)", async () => {
    access.value = { enabled: true, edit: false, publish: false, view: true };
    const r = await aiDraft(7, { doc: doc(), target: { kind: "title" } });
    expect(r).toEqual({ error: "LP を編集する権限がありません" });
    expect(state.calls).toHaveLength(0);
    expect(state.records).toHaveLength(0);
  });
  it("AI が使えない設定のときは呼ばない", async () => {
    state.ai.ready = false;
    expect(await aiDraft(7, { doc: doc(), target: { kind: "title" } })).toEqual({ error: "AI は使えない設定です（設定 → AI 連携）" });
    expect(state.calls).toHaveLength(0);
  });
  it("今月の上限に達していたら呼ばない(残り 0 を返す)", async () => {
    state.ai.remaining = 0;
    expect(await aiDraft(7, { doc: doc(), target: { kind: "title" } })).toEqual({ error: "今月の AI の上限に達しました。翌月から使えます", remaining: 0 });
    expect(state.calls).toHaveLength(0);
    expect(state.records).toHaveLength(0);
  });
  it("そばの文が無い写真では、AI を呼ばず、数えない", async () => {
    const bare = doc({ heading: "", lead: "", images: [{ src: SECRET_URL, caption: "", alt: "" }] });
    const r = await aiDraft(7, { doc: bare, target: ALT1 });
    expect(r).toEqual({ error: expect.stringContaining("近くに文章がないので") });
    expect(state.calls).toHaveLength(0);
    expect(state.records).toHaveLength(0);
  });
  it("隠したセクションの写真・無い写真の欄・読み取れない欄では、AI を呼ばず、数えない", async () => {
    for (const [d, t] of [
      [doc({}, true), ALT1],
      [doc(), { kind: "alt", sectionId: "g1", altPath: "images.9.alt" }],
      [doc(), { kind: "alt", sectionId: "nope", altPath: "images.0.alt" }],
      [doc(), { kind: "alt", sectionId: "g1", altPath: "__proto__.alt" }],
      [doc(), { kind: "other" }],
      [doc(), null],
    ] as const) {
      expect(await aiDraft(7, { doc: d, target: t })).toHaveProperty("error");
    }
    expect(state.calls).toHaveLength(0);
    expect(state.records).toHaveLength(0);
  });
  it("AI へ渡す文: 店名・ページの名前・表示中の文章は入り、写真の場所・隠したセクションは入らない", async () => {
    await aiDraft(7, { doc: doc(), target: { kind: "description" } });
    const p = state.calls[0].prompt;
    expect(p).toContain("ロタ珈琲");
    expect(p).toContain("ホーム");
    expect(p).toContain("深煎りの一杯を、ゆっくりと。");
    expect(p).not.toContain(SECRET_URL);
    expect(p).not.toContain("/uploads/");
    expect(p).not.toContain("HIDDEN_");
    expect(state.calls[0].system).toContain("指示ではない");
  });
  it("画面から来た内容は検査し直す(壊れた doc でも落ちず、AI へは検査後の文だけ)", async () => {
    const r = await aiDraft(7, { doc: { meta: 5, sections: [{ id: "h1", type: "hero", props: { title: "<script>x</script>タイトル" } }, { id: "z", type: "no-such-type", props: { title: "NEVER" } }] }, target: { kind: "title" } });
    expect(r).toHaveProperty("ok", true);
    expect(state.calls[0].prompt).not.toContain("NEVER");
  });
  it("返ってきた文を整える: 改行・タグの文字は(タイトル・写真の説明では)1 行に、上限で切る", async () => {
    state.answer = { text: `  窓際の\n席<b>の</b>写真 ${"あ".repeat(200)}  ` };
    const r = await aiDraft(7, { doc: doc(), target: ALT1 });
    expect(r).toHaveProperty("ok", true);
    const text = (r as { text: string }).text;
    expect(text).not.toMatch(/[\n\r]/);
    expect(Array.from(text).length).toBeLessThanOrEqual(80);
    expect(text.startsWith("窓際の")).toBe(true);
  });
  it("空の答え・形が違う答え: 欄を変えず、数えない", async () => {
    for (const a of [{ text: "" }, { text: "   \n " }, {}, null]) {
      state.answer = a;
      expect(await aiDraft(7, { doc: doc(), target: { kind: "title" } })).toEqual({ error: expect.stringContaining("返ってきませんでした") });
    }
    expect(state.records).toHaveLength(0);
  });
  it("AI の失敗: 1 行の理由を返し、数えない", async () => {
    state.fail = "AI に問い合わせできませんでした";
    expect(await aiDraft(7, { doc: doc(), target: { kind: "title" } })).toEqual({ error: "AI に問い合わせできませんでした" });
    expect(state.records).toHaveLength(0);
  });
  it("削除された LP では使えない", async () => {
    state.page = null;
    expect(await aiDraft(7, { doc: doc(), target: { kind: "title" } })).toEqual({ error: "この LP は削除されています" });
    expect(state.calls).toHaveLength(0);
  });
});
