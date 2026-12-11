import { ImageResponse } from "next/og";
import { OG_IMAGE_SIZE } from "@/lp/core/seo-head";
import { layoutOg } from "@/lp/core/seo-og";
import { getOgFont } from "@/lp/server/og/font";
import { getOgText } from "@/lp/server/seo";

// シェアしたとき(LINE・X・Facebook など)に出る画像を、サイトの設定の画像が無いときに自動で作る(1200×630)。
// 店名とキャッチコピーだけの、シンプルな画像。日本語の書体は同梱したもの(src/lp/server/og/。実行のときに外から取らない)。
// 絵文字・制御用の字は画像に入れない。書体に無いほかの字が店名にあるとき、店名が空のときは、画像を作らない(404)(core/seo-og.ts)。
// 行は、書体の字の幅から自分で割る(core/seo-og.ts の layoutOg)。1 行ずつ別の要素に入れ、描画側の折り返しには任せない(長い名前が行に収まらず重なるのを防ぐ)。
// 画像の URL には文字の目印(?v=)が付くので、文字が変わらない限り長くキャッシュさせる
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request, ctx: RouteContext<"/site-assets/og/[slug]">) {
  const { slug } = await ctx.params;
  const text = await getOgText(slug);
  if (!text) return new Response("not found", { status: 404, headers: { "Cache-Control": "no-store" } });
  const versioned = new URL(request.url).searchParams.has("v");
  const font = await getOgFont();
  const lay = layoutOg(text, font.widthOf);
  const res = new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "center", background: "#faf7f2", color: "#2b2622", padding: "0 80px", borderLeft: "24px solid #b08a5b" }}>
        <div style={{ display: "flex", flexDirection: "column", fontSize: lay.nameSize, lineHeight: 1.3, fontWeight: 700 }}>
          {lay.nameLines.map((line, i) => (
            <div key={i} style={{ display: "flex", whiteSpace: "nowrap" }}>{line}</div>
          ))}
        </div>
        {lay.catchLines.length ? (
          <div style={{ display: "flex", flexDirection: "column", marginTop: 32, fontSize: lay.catchSize, lineHeight: 1.4, color: "#5c534a", fontWeight: 700 }}>
            {lay.catchLines.map((line, i) => (
              <div key={i} style={{ display: "flex", whiteSpace: "nowrap" }}>{line}</div>
            ))}
          </div>
        ) : null}
      </div>
    ),
    { ...OG_IMAGE_SIZE, fonts: [{ name: "Noto Sans JP", data: font.data, weight: 700, style: "normal" }] },
  );
  res.headers.set("Cache-Control", versioned ? "public, max-age=31536000, immutable" : "public, max-age=3600");
  return res;
}
