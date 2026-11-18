import "server-only";
import { getLpSettings } from "@/lib/lp/settings";
import { reviewUrlFor } from "@/lib/domain/social";
import { getConnection, getSocialSettings } from "./store";

/** Google の口コミを書くページの URL(LP 作成がオンで、場所か URL が設定されているとき。無ければ null) */
export async function currentReviewUrl(): Promise<string | null> {
  if (!(await getLpSettings()).enabled) return null;
  const [s, google] = await Promise.all([getSocialSettings(), getConnection("google")]);
  const placeId = s.placeId ?? ((google?.meta?.placeId as string | null | undefined) ?? null);
  return reviewUrlFor({ placeId, reviewUrl: s.reviewUrl }, (google?.meta?.newReviewUri as string | null | undefined) ?? null);
}
