import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { type OgFontMetrics, parseWoff } from "./woff";

// 同梱の書体(WOFF)を読んで、(1) 画像に渡すバイト列、(2) 字ごとの幅(行に割るため)、(3) cmap(字の一覧)を返す。外へは通信しない。

export type OgFont = OgFontMetrics & { data: Buffer };

export const OG_FONT_FILE = "src/lp/server/og/NotoSansJP-Bold-subset.woff";

let loaded: Promise<OgFont> | null = null;
export function getOgFont(): Promise<OgFont> {
  return (loaded ??= readFile(path.join(process.cwd(), OG_FONT_FILE)).then((data) => ({ data, ...parseWoff(data) })));
}
