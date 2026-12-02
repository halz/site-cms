import "server-only";
import { revalidateTag, updateTag } from "next/cache";
import { LP_CACHE_TAG } from "./store";

// 公開ページのキャッシュを消す(次に開いたときに、新しい内容で作り直す)。
// Next.js の決まりで、Server Action の中と Route Handler の中では使える関数が違うので 2 つに分けている

/** Server Action の中で呼ぶ(保存した直後から新しい内容になる) */
export function invalidateLpInAction(): void {
  updateTag(LP_CACHE_TAG);
}

/** Route Handler(API のルート)の中で呼ぶ */
export function invalidateLpInRoute(): void {
  revalidateTag(LP_CACHE_TAG, "max");
}
