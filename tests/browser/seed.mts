// 使い捨ての DB に、実ブラウザのテストで使うページと写真を入れる(scripts/browser-test/run.mts から動く)
import { db } from "@/db/client";
import { lpAssets, lpPages } from "@/db/schema";
import { PAGE_ID, PAGE_SLUG, type PageKind, pageDoc } from "./docs";
import { PIXEL_ID, PIXEL_PNG } from "./pixel";

const now = new Date().toISOString();
for (const kind of Object.keys(PAGE_ID) as PageKind[]) {
  await db.insert(lpPages).values({ id: PAGE_ID[kind], title: `テスト ${kind}`, slug: PAGE_SLUG[kind], isHome: kind === "input", draft: pageDoc(kind), published: null, updatedAt: now });
}
await db.insert(lpAssets).values({ id: PIXEL_ID, pageId: PAGE_ID.direct, contentType: "image/png", size: PIXEL_PNG.length, data: PIXEL_PNG });
console.log("seeded browser-test pages");
