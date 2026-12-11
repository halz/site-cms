import "server-only";
import { after } from "next/server";
import { buildIndexNowBody, canonicalUrl, indexNowAllowed } from "@/lp/core/seo-files";
import { sendIndexNow } from "@/lp/server/indexnow-send";
import { getLpSettings, saveLpSettings } from "@/lp/server/settings";
import { lpUrlOptions } from "@/lp/server/origin";

// 公開・非公開・削除のあとに、Bing などへ「このページが変わりました」と知らせる(IndexNow)。
// 送るのは、本番の環境で、検索に載せる設定と公開の知らせの両方がオンのときだけ。送り先は決め打ち。失敗しても、公開の操作は止めない(待たない・やり直さない)

/** IndexNow のキー(サイトごとに 1 つ。公開してよい値)。まだ無ければ作って保存する */
export async function ensureIndexNowKey(): Promise<string> {
  const s = await getLpSettings();
  if (s.indexNowKey) return s.indexNowKey;
  const key = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");
  await saveLpSettings({ ...s, indexNowKey: key });
  return key;
}

/**
 * ページの公開・非公開・削除のあとに、そのページの URL(ホームの付け替えは、/ とそのページの両方)を知らせる(公開の操作が終わってから、裏で送る)。
 * Server Action の中から呼ぶ。送らない設定・環境なら、何もしない
 */
export async function queueIndexNow(pages: { slug: string; isHome: boolean }[]): Promise<void> {
  try {
    const settings = await getLpSettings();
    if (!indexNowAllowed({ VERCEL_ENV: process.env.VERCEL_ENV }, settings)) return;
    const opts = await lpUrlOptions();
    const origin = canonicalUrl({ slug: "x", isHome: true }, opts).replace(/\/$/, "");
    const urls = pages.map((p) => canonicalUrl(p, opts));
    after(async () => {
      try {
        const key = await ensureIndexNowKey();
        const body = buildIndexNowBody(origin, key, urls);
        if (body) await sendIndexNow(body);
      } catch {
        /* 公開の操作を止めない */
      }
    });
  } catch {
    /* 公開の操作を止めない */
  }
}
