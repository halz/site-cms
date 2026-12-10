import { readFile } from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";
import { OG_IMAGE_SIZE } from "@/lp/core/seo-head";
import { getOgText } from "@/lp/server/seo";

// シェアしたとき(LINE・X・Facebook など)に出る画像を、サイトの設定の画像が無いときに自動で作る(1200×630)。
// 店名とキャッチコピーだけの、シンプルな画像。日本語の書体は同梱したもの(src/lp/server/og/。実行のときに外から取らない)。
// 書体に無い文字(絵文字など)は、□ にならないよう画像に入れない(core/seo-og.ts)。店名が空のときは画像を作らない(404)。
// 画像の URL には文字の目印(?v=)が付くので、文字が変わらない限り長くキャッシュさせる
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

let fontData: Promise<Buffer> | null = null;
const font = () => (fontData ??= readFile(path.join(process.cwd(), "src/lp/server/og/NotoSansJP-Bold-subset.woff")));

export async function GET(request: Request, ctx: RouteContext<"/site-assets/og/[slug]">) {
  const { slug } = await ctx.params;
  const text = await getOgText(slug);
  if (!text) return new Response("not found", { status: 404, headers: { "Cache-Control": "no-store" } });
  const versioned = new URL(request.url).searchParams.has("v");
  const res = new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "center", background: "#faf7f2", color: "#2b2622", padding: "0 80px", borderLeft: "24px solid #b08a5b" }}>
        <div style={{ display: "flex", fontSize: text.nameSize, lineHeight: 1.3, fontWeight: 700 }}>{text.name}</div>
        {text.catchphrase ? <div style={{ display: "flex", marginTop: 32, fontSize: text.catchSize, lineHeight: 1.4, color: "#5c534a", fontWeight: 700 }}>{text.catchphrase}</div> : null}
      </div>
    ),
    { ...OG_IMAGE_SIZE, fonts: [{ name: "Noto Sans JP", data: await font(), weight: 700, style: "normal" }] },
  );
  res.headers.set("Cache-Control", versioned ? "public, max-age=31536000, immutable" : "public, max-age=3600");
  return res;
}
