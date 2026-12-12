// かんたん開設の AI(P11b)の答えの形(zod)。core/setup-ai.ts の SetupAiAnswer と同じ形。
// 本物の AI も偽の AI(host/ai-fake.ts)も、同じこの検査を通る。形が違えば、下書きは作らない(ページは変えない)
import { z } from "zod";
import type { SetupAiAnswer } from "@/lp/core/setup-ai";

export const setupAiAnswerSchema = z.object({
  sections: z
    .array(
      z.object({
        n: z.number().int().min(1).max(60),
        fields: z
          .array(
            z.object({
              path: z.string().max(100),
              value: z.string().max(2000),
              source: z.enum(["paste", "instagram", "shop"]).nullable(),
            }),
          )
          .max(400),
      }),
    )
    .max(60),
}) satisfies z.ZodType<SetupAiAnswer>;
