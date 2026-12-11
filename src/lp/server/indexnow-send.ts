import "server-only";
import { INDEX_NOW_ENDPOINT, INDEX_NOW_TIMEOUT_MS } from "@/lp/core/seo-files";

// IndexNow を実際に送る処理(通信と時限の生成)。core は「送る内容の組み立て」と「送ってよいかの判定」だけを持ち、通信はここに置く。
// 送り先は決め打ち(INDEX_NOW_ENDPOINT)。1 回だけ・3 秒の時限・リダイレクトは辿らない・失敗は例外にしない(やり直さない)

export type IndexNowFetch = (url: string, init: { method: string; headers: Record<string, string>; body: string; signal: AbortSignal; redirect: "error" }) => Promise<{ status: number }>;

/** 1 回だけ送る。成功しても失敗しても例外は投げない(結果だけ返す)。テストでは fetchImpl に作り物を渡す */
export async function sendIndexNow(body: { host: string; key: string; keyLocation: string; urlList: string[] }, fetchImpl: IndexNowFetch = fetch as unknown as IndexNowFetch): Promise<{ sent: boolean; status: number | null }> {
  try {
    const res = await fetchImpl(INDEX_NOW_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(INDEX_NOW_TIMEOUT_MS),
      redirect: "error",
    });
    return { sent: true, status: res.status };
  } catch {
    return { sent: false, status: null };
  }
}
