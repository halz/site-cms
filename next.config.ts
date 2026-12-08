import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // 伝票写真(クライアントで縮小済み・最大 ~1MB)を Server Action で受け取るため
  experimental: { serverActions: { bodySizeLimit: "5mb" } },
  // LP の Web フォント(public/site-assets/fonts。src/lp/core/fonts.ts)。ファイル名に版(v1)が入っているので、1 年キャッシュさせる。
  // ライセンスの全文は日本語の見出しを含むので、文字コードを UTF-8 と明示する
  async headers() {
    return [
      { source: "/site-assets/fonts/:file(v1-[a-z]+\\.css)", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] },
      { source: "/site-assets/fonts/v1/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] },
      { source: "/site-assets/fonts/LICENSE.txt", headers: [{ key: "Content-Type", value: "text/plain; charset=utf-8" }, { key: "Cache-Control", value: "public, max-age=3600" }] },
    ];
  },
};

export default nextConfig;
