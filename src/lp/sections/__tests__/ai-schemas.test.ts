// AI の答えの形(ai-schema.ts)と、定義の「今の内容」(def.ts の ai.current)がそろっていることを確かめる。
// そろっていないと、AI に見せた内容を AI が返せない・返しても反映されない
import { describe, expect, it } from "vitest";
import { currentFields } from "@/lp/core/ai";
import { LP_SECTION_TYPES, type LpSection, newSection } from "@/lp/core/doc";
import { proposalSchema, SECTION_AI_FIELDS } from "../ai-schemas";
import { SECTION_DEFS } from "../defs";

describe("AI の答えの形", () => {
  it("登録した種類のすべてに、形がある", () => {
    expect(Object.keys(SECTION_AI_FIELDS).sort()).toEqual(Object.keys(SECTION_DEFS).sort());
  });

  it.each(LP_SECTION_TYPES)("%s: 形の項目は「今の内容」の項目と同じ(デザイン案は共通で足す)", (type) => {
    const current = currentFields(newSection(type, "a") as LpSection);
    expect(Object.keys(current)).toEqual(["variant", ...Object.keys(SECTION_AI_FIELDS[type])]);
    expect(SECTION_AI_FIELDS[type]).not.toHaveProperty("variant");
  });

  it.each(LP_SECTION_TYPES)("%s: 今の内容は形どおり。選べないデザイン案は通らない", (type) => {
    const fields = currentFields(newSection(type, "a") as LpSection);
    expect(proposalSchema(type).safeParse({ proposals: [{ summary: "x", fields }] }).success).toBe(true);
    expect(proposalSchema(type).safeParse({ proposals: [{ summary: "x", fields: { ...fields, variant: "no-such-variant" } }] }).success).toBe(false);
  });
});
