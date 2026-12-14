import { checkSetupApplied } from "../../ai-actions";

// 「AI の下書きを保存できたか」を読むだけの窓口(何も書かない)。
// サーバーの操作(Server Action)ではなく普通の GET にしているのは、画面側の Server Action が 1 つずつしか流れない(前の操作の返事を待つ)ため:
// 書く操作の返事が来ないまま 90 秒たったとき、同じ Server Action の列に並べると、確かめも一緒に止まってしまう。
// 編集できる人かの確認・読み方は checkSetupApplied と同じ(/admin は proxy の認証の中)
export const dynamic = "force-dynamic";

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const params = new URL(req.url).searchParams;
  const res = await checkSetupApplied(Number(id), params.get("base") ?? "", params.get("run") ?? "");
  return Response.json(res, { headers: { "Cache-Control": "no-store" } });
}
