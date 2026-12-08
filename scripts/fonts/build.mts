// Web フォントの取り込み(npm run fonts:build)。ビルド・CI・デプロイでは動かさない(結果のファイルを public/site-assets/fonts/ に置いてコミットしてある)。
// フォントを入れ替える・太さを変えるときだけ、ネットワークのある手元で動かす。
//   1. src/lp/core/fonts.ts の読み込み一覧(LP_WEB_PLAN)にあるフォントの 1 本ずつを、Google Fonts の CSS API(fonts.googleapis.com/css2)で引く
//   2. CSS に書かれている woff2 を、配られている形のまま保存する(サブセット化・名前の変更などの加工はしない)
//   3. @font-face の CSS は Google の返したものから、url() だけを自分のサイトのパスに書き換える(unicode-range などは触らない)。
//      英字のフォントは、使わない言語(cyrillic・vietnamese など)の宣言を CSS から外す(ファイルも取り込まない)。日本語のフォントはすべて残す
//   4. スタイルごとに 1 本の CSS(v1-<style>.css)にまとめる
//   5. 各フォントの OFL.txt(著作権表示・ライセンス全文)を google/fonts リポジトリから取って、そのまま LICENSE.txt に並べる
// 訪問者のブラウザーは Google へは通信しない(このスクリプトを動かす手元だけが通信する)。
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { faceId, LP_WEB_FONT_BASE, LP_WEB_FONT_VERSION, LP_WEB_JA_FAMILIES, LP_WEB_PLAN, lpWebFaceDir, lpWebFaces, type LpWebFace } from "../../src/lp/core/fonts";
import { LP_STYLE_IDS } from "../../src/lp/core/style";

const OUT = join(process.cwd(), "public", LP_WEB_FONT_BASE);
// css2 API が woff2 を返す、新しめのブラウザーの User-Agent(これで woff2 + unicode-range の分割になる)
const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36";
const LATIN_KEEP = new Set(["latin", "latin-ext"]);

/** フォントの名前 → google/fonts リポジトリのフォルダー(OFL.txt の場所) */
const OFL_DIR: Record<string, string> = {
  "Shippori Mincho": "shipporimincho",
  "Zen Old Mincho": "zenoldmincho",
  "Noto Sans JP": "notosansjp",
  "Zen Kaku Gothic New": "zenkakugothicnew",
  "Zen Maru Gothic": "zenmarugothic",
  "Cormorant Garamond": "cormorantgaramond",
  Jost: "jost",
  Oswald: "oswald",
};

async function get(url: string, init?: RequestInit): Promise<Response> {
  let last: unknown;
  for (let i = 0; i < 4; i++) {
    try {
      const r = await fetch(url, init);
      if (r.ok) return r;
      last = new Error(`${r.status} ${url}`);
    } catch (e) {
      last = e;
    }
    await new Promise((r) => setTimeout(r, 500 * (i + 1)));
  }
  throw last;
}

function cssUrl(f: LpWebFace): string {
  const fam = f.family.replace(/ /g, "+");
  const spec = f.italic ? `ital,wght@0,${f.weight};1,${f.weight}` : `wght@${f.weight}`;
  return `https://fonts.googleapis.com/css2?family=${fam}:${spec}&display=swap`;
}

type Block = { subset: string; css: string };
/** @font-face を順に取り出す。直前に /* latin *\/ のような名前があれば subset、無ければ "" (日本語の字の分割は名前が付かない) */
function parseBlocks(css: string): Block[] {
  const out: Block[] = [];
  const re = /(?:\/\*\s*([^*]+?)\s*\*\/\s*)?(@font-face\s*\{[^}]*\})/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(css))) out.push({ subset: m[1] ?? "", css: m[2] });
  return out;
}

async function pool<T>(items: T[], n: number, fn: (x: T) => Promise<void>) {
  let i = 0;
  await Promise.all(
    Array.from({ length: n }, async () => {
      while (i < items.length) await fn(items[i++]);
    }),
  );
}

async function buildFace(f: LpWebFace): Promise<string> {
  const id = faceId(f);
  const dir = join(process.cwd(), "public", lpWebFaceDir(f));
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const ja = (LP_WEB_JA_FAMILIES as readonly string[]).includes(f.family);
  const css = await (await get(cssUrl(f), { headers: { "User-Agent": UA } })).text();
  const blocks = parseBlocks(css).filter((b) => ja || LATIN_KEEP.has(b.subset));
  if (!blocks.length) throw new Error(`${f.family}: @font-face が見つかりません`);
  const files = new Map<string, string>(); // 元の URL → 保存したファイル名
  const out: string[] = [];
  const todo: { url: string; name: string }[] = [];
  for (const b of blocks) {
    const m = /url\(([^)]+)\)/.exec(b.css);
    if (!m) throw new Error(`${f.family}: url() が見つかりません`);
    const url = m[1].replace(/^['"]|['"]$/g, "");
    let name = files.get(url);
    if (!name) {
      name = `${files.size}.woff2`;
      files.set(url, name);
      todo.push({ url, name });
    }
    const rule = b.css.replace(m[0], `url(${lpWebFaceDir(f)}/${name})`);
    out.push(b.subset ? `/* ${b.subset} */\n${rule}` : rule);
  }
  await pool(todo, 8, async ({ url, name }) => {
    const buf = Buffer.from(await (await get(url)).arrayBuffer());
    if (buf.subarray(0, 4).toString("latin1") !== "wOF2") throw new Error(`${f.family}: woff2 ではありません ${url}`);
    writeFileSync(join(dir, name), buf);
  });
  console.log(`${id}: ${blocks.length} 宣言 / ${files.size} ファイル`);
  return out.join("\n");
}

async function main() {
  mkdirSync(OUT, { recursive: true });
  const cache = new Map<string, string>();
  for (const style of LP_STYLE_IDS) {
    const parts = [`/* Web フォント(${style})。scripts/fonts/build.mts が作る。url() 以外は Google Fonts の配信のまま。ライセンス: ${LP_WEB_FONT_BASE}/LICENSE.txt */`];
    for (const f of lpWebFaces(LP_WEB_PLAN[style])) {
      const id = faceId(f);
      if (!cache.has(id)) cache.set(id, await buildFace(f));
      parts.push(cache.get(id)!);
    }
    writeFileSync(join(OUT, `${LP_WEB_FONT_VERSION}-${style}.css`), parts.join("\n") + "\n");
  }

  // ライセンス: 使うフォントの OFL.txt を、そのまま並べる
  const used = [...new Set(LP_STYLE_IDS.flatMap((s) => lpWebFaces(LP_WEB_PLAN[s]).map((f) => f.family)))].sort();
  const date = new Date().toISOString().slice(0, 10);
  const sections: string[] = [
    "Fonts used by the web pages of this site / このサイトのページが使うフォント",
    "",
    "Each font below is distributed under the SIL Open Font License, Version 1.1 (OFL).",
    "The font files are served from this site, unmodified, as distributed by Google Fonts.",
    "以下のフォントは SIL Open Font License 1.1 のもとで配布されています。フォントのファイルは、Google Fonts で配られている形のまま、このサイトから配信しています。",
    "",
    `Fonts: ${used.join(", ")}`,
    `Source of each licence text: https://github.com/google/fonts (ofl/<font>/OFL.txt), retrieved ${date}`,
  ];
  for (const fam of used) {
    const dir = OFL_DIR[fam];
    if (!dir) throw new Error(`${fam}: OFL.txt の場所が未登録です`);
    const url = `https://raw.githubusercontent.com/google/fonts/main/ofl/${dir}/OFL.txt`;
    const text = (await (await get(url)).text()).replace(/\r\n/g, "\n").trimEnd();
    sections.push("", "=".repeat(78), `${fam}`, `Source: https://github.com/google/fonts/blob/main/ofl/${dir}/OFL.txt`, "=".repeat(78), "", text);
  }
  writeFileSync(join(OUT, "LICENSE.txt"), sections.join("\n") + "\n");
  console.log(`LICENSE.txt: ${used.length} フォント`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
