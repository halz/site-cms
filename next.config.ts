import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // 伝票写真(クライアントで縮小済み・最大 ~1MB)を Server Action で受け取るため
  experimental: { serverActions: { bodySizeLimit: "5mb" } },
};

export default nextConfig;
