// 実ブラウザのテスト専用: https://〜.test の名前(予約された、実在しない名前)を、手元の http のサーバーにつなぐ。
// 製品のコードは、本番ビルドでは手元・http を許さない(https の公開の名前だけ)。だからテストは、MyCRM も管理画面も https の名前で開く。
// ブラウザの通信は、Playwright の route が受けて、手元(localhost)の同じ番号のポートへ http で渡す(Host は元の名前のまま・x-forwarded-proto は https)。
// 外には出ない(渡す先は localhost だけ。ここで受けない通信は、fixtures.ts の「外へ出る通信は失敗」の見張りに止められる)
import { request as httpRequest } from "node:http";
import type { BrowserContext } from "@playwright/test";

const TEST_URL = /^https:\/\/[a-z0-9-]+(\.[a-z0-9-]+)*\.test(:\d+)?\//;

export async function bridgeTestHosts(context: BrowserContext): Promise<void> {
  await context.route(
    (url) => TEST_URL.test(url.href),
    async (route) => {
      const req = route.request();
      const u = new URL(req.url());
      const headers = await req.allHeaders();
      // WebKit は、保存してある Cookie を route の中の要求に載せないことがあるので、保存庫から足す
      if (!headers.cookie) {
        const cookies = await context.cookies(u.href);
        if (cookies.length) headers.cookie = cookies.map((c) => `${c.name}=${c.value}`).join("; ");
      }
      headers.host = u.host;
      headers["x-forwarded-proto"] = "https";
      delete headers["content-length"];
      const body = req.postDataBuffer();
      try {
        const res = await new Promise<import("node:http").IncomingMessage>((ok, no) => {
          const r = httpRequest({ host: "localhost", port: Number(u.port || 443), path: u.pathname + u.search, method: req.method(), headers: { ...headers, ...(body ? { "content-length": String(body.length) } : {}) } }, ok);
          r.on("error", no);
          r.end(body ?? undefined);
        });
        const chunks: Buffer[] = [];
        for await (const c of res) chunks.push(c as Buffer);
        const out: Record<string, string> = {};
        for (const [k, v] of Object.entries(res.headers)) if (v !== undefined) out[k] = Array.isArray(v) ? v.join("\n") : v;
        delete out["transfer-encoding"];
        delete out["content-length"];
        // 「渡した返事」の転送(303 など)は、ブラウザが次の要求を route に通さず、名前を引こうとして失敗する。
        // 転送の返事は、同じ行き先への移動(meta refresh と location.replace)に置き換える。Set-Cookie など、ほかのヘッダーはそのまま
        const status = res.statusCode ?? 502;
        const loc = out.location;
        if ([301, 302, 303, 307, 308].includes(status) && loc) {
          const to = new URL(loc, u).href;
          delete out.location;
          out["content-type"] = "text/html; charset=utf-8";
          const html = `<!doctype html><meta http-equiv="refresh" content="0;url=${to.replace(/"/g, "&quot;")}"><script>location.replace(${JSON.stringify(to)})</script>`;
          await route.fulfill({ status: 200, headers: out, body: html });
          return;
        }
        await route.fulfill({ status: res.statusCode ?? 502, headers: out, body: Buffer.concat(chunks) });
      } catch {
        await route.abort("connectionrefused");
      }
    },
  );
}

/** https の名前で見たときの origin(例: https://crm.shop.test:3000) */
export const testOrigin = (name: string, port: number | string) => `https://${name}.shop.test:${port}`;
