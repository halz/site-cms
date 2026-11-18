import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";

// 伝票(納品書・請求書・レシート)の写真から仕入情報を読み取る。Claude の画像入力 + 構造化出力
// ANTHROPIC_API_KEY が未設定なら使えない(画面は手入力にフォールバック)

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

const MODEL = "claude-sonnet-5-5"; // 伝票の読み取りは速さとコスト重視で Sonnet の最新版

export function isOcrEnabled() {
  return Boolean(process.env.ANTHROPIC_API_KEY);
}

const SYSTEM = `あなたは日本の美容室の仕入伝票を読み取るアシスタントです。
写真は美容ディーラーの納品書・請求書、ネット通販の明細、ドラッグストア等のレシートのいずれかです。
写っている文字だけを根拠に項目を埋め、読めない・存在しない項目は null にしてください。推測で値を作らないこと。
金額はすべて円の整数。単価が税抜表記で合計が税込の場合は、明細は伝票の表記どおりで構いません。`;

export async function readSlipImage(image: { base64: string; mediaType: "image/jpeg" | "image/png" | "image/webp" }) {
  const client = new Anthropic();
  const res = await client.beta.messages.parse({
    model: MODEL,
    max_tokens: 16000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "medium", format: betaZodOutputFormat(SlipSchema) },
    system: SYSTEM,
    messages: [
      {
        role: "user",
        content: [
          { type: "image", source: { type: "base64", media_type: image.mediaType, data: image.base64 } },
          { type: "text", text: "この伝票から仕入先・購入日・伝票番号・合計・明細を読み取ってください。" },
        ],
      },
    ],
  });
  if (res.stop_reason === "refusal") throw new OcrError("この画像は読み取れませんでした");
  if (res.stop_reason === "max_tokens" || !res.parsed_output) throw new OcrError("読み取り結果を解釈できませんでした");
  return res.parsed_output;
}

export class OcrError extends Error {}

/** 画面に出すエラー文言(API の種類ごと) */
export function ocrErrorMessage(e: unknown): string {
  if (e instanceof OcrError) return e.message;
  if (e instanceof Anthropic.AuthenticationError) return "AI の API キーが無効です。Vercel の ANTHROPIC_API_KEY を確認してください";
  if (e instanceof Anthropic.RateLimitError) return "AI が混み合っています。少し待ってからもう一度お試しください";
  if (e instanceof Anthropic.BadRequestError) return "画像を読み込めませんでした。撮り直してください";
  if (e instanceof Anthropic.APIConnectionError) return "AI に接続できませんでした。通信状況を確認してください";
  if (e instanceof Anthropic.APIError) return `AI の読み取りに失敗しました(${e.status})`;
  return "読み取りに失敗しました";
}
