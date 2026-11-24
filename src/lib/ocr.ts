import "server-only";
import { z } from "zod";
import { AiError, generateJson } from "@/lib/ai/client";
import { isAiFeatureReady } from "@/lib/ai/settings";

// 伝票(納品書・請求書・レシート)の写真から仕入情報を読み取る。AI の画像入力 + 決まった形の答え(JSON)
// 接続先とモデルは「設定 → AI 連携」で選ぶ(既定は Anthropic の Sonnet。キーは設定画面か ANTHROPIC_API_KEY)。
// 接続先の設定が済んでいなければ使えない(画面は手入力にフォールバック)

export const SlipSchema = z.object({
  supplierName: z.string().nullable().describe("発行元(仕入先)の会社・店舗名。不明なら null"),
  purchaseDate: z.string().nullable().describe("購入日・納品日・発行日を YYYY-MM-DD で。和暦は西暦に直す。不明なら null"),
  slipNo: z.string().nullable().describe("伝票番号・請求番号・レシート番号。なければ null"),
  total: z.number().nullable().describe("税込合計金額(円)。なければ null"),
  lines: z
    .array(
      z.object({
        name: z.string().describe("品名(伝票の表記のまま。色番号・容量も含める)"),
        janCode: z.string().nullable().describe("JAN/バーコードの数字が書かれていれば。なければ null"),
        quantity: z.number().nullable().describe("数量。読めなければ null"),
        unitCost: z.number().nullable().describe("税込の単価(円)。税抜しかなければ税抜で。読めなければ null"),
        amount: z.number().nullable().describe("その行の金額(円)"),
      }),
    )
    .describe("商品の明細行。送料・値引き・小計・税の行は含めない"),
});
export type SlipOcr = z.infer<typeof SlipSchema>;

export async function isOcrEnabled() {
  return isAiFeatureReady("ocr");
}

const SYSTEM = `あなたは日本の美容室の仕入伝票を読み取るアシスタントです。
写真は美容ディーラーの納品書・請求書、ネット通販の明細、ドラッグストア等のレシートのいずれかです。
写っている文字だけを根拠に項目を埋め、読めない・存在しない項目は null にしてください。推測で値を作らないこと。
金額はすべて円の整数。単価が税抜表記で合計が税込の場合は、明細は伝票の表記どおりで構いません。`;

export async function readSlipImage(image: { base64: string; mediaType: "image/jpeg" | "image/png" | "image/webp" }): Promise<SlipOcr> {
  return generateJson({
    feature: "ocr",
    system: SYSTEM,
    prompt: "この伝票から仕入先・購入日・伝票番号・合計・明細を読み取ってください。",
    images: [image],
    schema: SlipSchema,
    schemaName: "purchase_slip",
  });
}

/** 画面に出すエラー文言 */
export function ocrErrorMessage(e: unknown): string {
  if (e instanceof AiError) return e.message;
  return "読み取りに失敗しました";
}
