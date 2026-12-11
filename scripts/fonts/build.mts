// Web フォントの取り込み(npm run fonts:build)。ビルド・CI・デプロイでは動かさない(結果のファイルを public/site-assets/fonts/ に置いてコミットしてある)。
// フォントを入れ替える・太さを変えるときだけ、ネットワークのある手元で動かす。
//   1. src/lp/core/fonts.ts の読み込み一覧(LP_WEB_PLAN)にあるフォントの 1 本ずつを、Google Fonts の CSS API(fonts.googleapis.com/css2)で引く
//   2. CSS に書かれている woff2 を、配られている形のまま保存する(サブセット化・名前の変更などの加工はしない)
//   3. @font-face の CSS は Google の返したものから、url() だけを自分のサイトのパスに書き換える(unicode-range などは触らない)。
//      英字のフォントは、使わない言語(cyrillic・vietnamese など)の宣言を CSS から外す(ファイルも取り込まない)。日本語のフォントはすべて残す
//   4. スタイルごとに 1 本の CSS(v1-<style>.css)にまとめる
//   5. 各フォントの OFL.txt(著作権表示・ライセンス全文)を google/fonts リポジトリから取って、そのまま LICENSE.txt に並べる
//   6. 取得元の URL・取得日・sha256 の一覧を scripts/fonts/manifest.json に書く(src/lp/core/__tests__/fonts-manifest.test.ts が、置いたファイルと照らし合わせる)
// 訪問者のブラウザーは Google へは通信しない(このスクリプトを動かす手元だけが通信する)。
//
// 上書きの禁止: ファイル・CSS は 1 年の immutable キャッシュで配る(名前に版 LP_WEB_FONT_VERSION が入る)。同じ版のまま中身が変わると、
// 訪問者のブラウザーに残った古いファイルと食い違う。そこで、いまの manifest.json と同じ版で、すでにあるファイル・CSS の中身が変わるときは、書かずに止める。
//   ・main に入ったあとにフォントを足す・変える → src/lp/core/fonts.ts の LP_WEB_FONT_VERSION を上げてから動かす(新しい版のフォルダー・CSS ができる)
//   ・まだ main に入っていない版を直すときだけ、--force で上書きする
//
// 同じファイルを取り直す(npm run fonts:build -- --from-manifest): いまの CSS API・google/fonts の main は引かず、manifest.json に書いてある URL(woff2)から取り、
// 書いてある sha256・大きさと合うことを確かめてから、置いてあるファイルと比べる(無い・違うものだけ書く)。1 つでも合わなければ、何も書かずに止める。
// CSS(v1-<style>.css)は取り直さず、置いてあるものが manifest の sha256 と合うことだけを確かめる。LICENSE.txt も、置いてあるものが manifest の sha256 と合うことだけを確かめる(google/fonts の main は引かない)。manifest.json は書き換えない。
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { faceId, LP_WEB_FONT_BASE, LP_WEB_FONT_VERSION, LP_WEB_JA_FAMILIES, LP_WEB_PLAN, lpWebFaceDir, lpWebFaces, type LpWebFace } from "../../src/lp/core/fonts";
import { LP_STYLE_IDS } from "../../src/lp/core/style";

const OUT = join(process.cwd(), "public", LP_WEB_FONT_BASE);
const MANIFEST = join(process.cwd(), "scripts", "fonts", "manifest.json");
const FORCE = process.argv.includes("--force");
const FROM_MANIFEST = process.argv.includes("--from-manifest");
const sha256 = (b: Buffer | string) => createHash("sha256").update(b).digest("hex");

export type ManifestFile = { url: string; sha256: string; bytes: number };
export type ManifestFace = { cssUrl: string; retrieved: string; files: Record<string, ManifestFile> };
export type Manifest = {
  version: string;
  faces: Record<string, ManifestFace>;
  styles: Record<string, { sha256: string; bytes: number }>;
  license: { sha256: string; bytes: number; sources: Record<string, string>; retrieved: string };
};
const TODAY = new Date().toISOString().slice(0, 10);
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

type Built = { css: string; face: ManifestFace; data: Map<string, Buffer> };

async function buildFace(f: LpWebFace, before: ManifestFace | undefined): Promise<Built> {
  const id = faceId(f);
  const ja = (LP_WEB_JA_FAMILIES as readonly string[]).includes(f.family);
  const css = await (await get(cssUrl(f), { headers: { "User-Agent": UA } })).text();
  const blocks = parseBlocks(css).filter((b) => ja || LATIN_KEEP.has(b.subset));
  if (!blocks.length) throw new Error(`${f.family}: @font-face が見つかりません`);
  const files = new Map<string, string>(); // 元の URL → 保存したファイル名
  const out: string[] = [];
  const todo: { url: string; name: string }[] = [];
  const data = new Map<string, Buffer>(); // ファイル名 → 中身
  const entries: Record<string, ManifestFile> = {};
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
    data.set(name, buf);
    entries[name] = { url, sha256: sha256(buf), bytes: buf.length };
  });
  console.log(`${id}: ${blocks.length} 宣言 / ${files.size} ファイル`);
  // 取得日: 中身(URL・ハッシュ)が前と同じなら、前の取得日のまま(動かすたびに manifest が変わらないように)
  const same = before && Object.keys(entries).length === Object.keys(before.files).length && Object.entries(entries).every(([k, v]) => before.files[k]?.sha256 === v.sha256 && before.files[k]?.url === v.url);
  const sorted = Object.fromEntries(Object.entries(entries).sort(([a], [b]) => parseInt(a) - parseInt(b)));
  return { css: out.join("\n"), face: { cssUrl: cssUrl(f), retrieved: same ? before.retrieved : TODAY, files: sorted }, data };
}

/** manifest.json の URL・sha256 のとおりに woff2 を取り直す(--from-manifest)。すべて合うことを確かめてから、無い・違うファイルだけ書く */
async function restoreFromManifest(m: Manifest) {
  if (m.version !== LP_WEB_FONT_VERSION) throw new Error(`manifest の版(${m.version})と LP_WEB_FONT_VERSION(${LP_WEB_FONT_VERSION})が違います`);
  const faces = new Map<string, LpWebFace>();
  for (const f of LP_STYLE_IDS.flatMap((s) => lpWebFaces(LP_WEB_PLAN[s]))) faces.set(faceId(f), f);
  const bad: string[] = [];
  const todo: { path: string; label: string; entry: ManifestFile }[] = [];
  for (const [id, f] of faces) {
    const face = m.faces[id];
    if (!face) {
      bad.push(`${id}: manifest に無い`);
      continue;
    }
    for (const [name, entry] of Object.entries(face.files)) todo.push({ path: join(process.cwd(), "public", lpWebFaceDir(f), name), label: `${id}/${name}`, entry });
  }
  for (const id of Object.keys(m.faces)) if (!faces.has(id)) bad.push(`${id}: 読み込み一覧(LP_WEB_PLAN)に無い`);
  const fetched = new Map<string, Buffer>();
  await pool(todo, 8, async ({ label, entry }) => {
    const buf = Buffer.from(await (await get(entry.url)).arrayBuffer());
    if (buf.length !== entry.bytes || sha256(buf) !== entry.sha256) bad.push(`${label}: 取り直した中身が manifest と合わない(${entry.url})`);
    else fetched.set(label, buf);
  });
  // CSS: 置いてあるものが manifest と合うか(取り直しはしない)
  for (const style of LP_STYLE_IDS) {
    const path = join(OUT, `${LP_WEB_FONT_VERSION}-${style}.css`);
    const want = m.styles[style];
    if (!want || !existsSync(path) || sha256(readFileSync(path)) !== want.sha256) bad.push(`${LP_WEB_FONT_VERSION}-${style}.css: 置いてあるものが manifest と合わない`);
  }
  // LICENSE: 置いてあるものが manifest と合うか(取り直しはしない)
  const licensePath = join(OUT, "LICENSE.txt");
  if (!existsSync(licensePath) || sha256(readFileSync(licensePath)) !== m.license.sha256) bad.push("LICENSE.txt: 置いてあるものが manifest と合わない");
  if (bad.length) {
    console.error(`manifest と合わないものが ${bad.length} 件あります。何も書かずに止めます:`);
    for (const b of bad.slice(0, 20)) console.error(`  ${b}`);
    process.exit(1);
  }
  let wrote = 0;
  for (const { path, label } of todo) {
    const buf = fetched.get(label)!;
    if (existsSync(path) && readFileSync(path).equals(buf)) continue;
    mkdirSync(join(path, ".."), { recursive: true });
    writeFileSync(path, buf);
    wrote++;
  }
  console.log(`--from-manifest: woff2 ${todo.length} ファイルを manifest の URL から取り直し、sha256・大きさが全部合いました(書いたのは ${wrote} 件。残りは置いてあるものと同じ)。CSS ${LP_STYLE_IDS.length} 本・LICENSE.txt も manifest と合います`);
}

async function main() {
  const old: Manifest | null = existsSync(MANIFEST) ? (JSON.parse(readFileSync(MANIFEST, "utf8")) as Manifest) : null;
  if (FROM_MANIFEST) {
    if (!old) throw new Error("manifest.json がありません");
    return restoreFromManifest(old);
  }
  const before = old && old.version === LP_WEB_FONT_VERSION ? old : null; // 版が上がっていれば、前の版とは別のフォルダー・CSS なので比べない
  const built = new Map<string, Built>();
  const styleCss: Record<string, string> = {};
  for (const style of LP_STYLE_IDS) {
    const parts = [`/* Web フォント(${style})。scripts/fonts/build.mts が作る。url() 以外は Google Fonts の配信のまま。ライセンス: ${LP_WEB_FONT_BASE}/LICENSE.txt */`];
    for (const f of lpWebFaces(LP_WEB_PLAN[style])) {
      const id = faceId(f);
      if (!built.has(id)) built.set(id, await buildFace(f, before?.faces[id]));
      parts.push(built.get(id)!.css);
    }
    styleCss[style] = parts.join("\n") + "\n";
  }

  // 上書きの禁止(上のコメント): 同じ版で、すでにあるファイル・CSS の中身が変わるなら止める
  if (before && !FORCE) {
    const changed: string[] = [];
    for (const [id, b] of built) {
      const was = before.faces[id];
      if (!was) continue;
      for (const [name, e] of Object.entries(b.face.files)) if (was.files[name] && was.files[name].sha256 !== e.sha256) changed.push(`${id}/${name}`);
      for (const name of Object.keys(was.files)) if (!b.face.files[name]) changed.push(`${id}/${name}(無くなる)`);
    }
    for (const style of LP_STYLE_IDS) if (before.styles[style] && before.styles[style].sha256 !== sha256(styleCss[style])) changed.push(`${LP_WEB_FONT_VERSION}-${style}.css`);
    if (changed.length) {
      console.error(`版 ${LP_WEB_FONT_VERSION} のファイル・CSS が ${changed.length} 件、前と中身が変わります(1 年の immutable キャッシュと食い違うので、書きません):`);
      for (const c of changed.slice(0, 20)) console.error(`  ${c}`);
      console.error("src/lp/core/fonts.ts の LP_WEB_FONT_VERSION を上げてから、もう一度動かしてください(まだ main に入っていない版を直すときだけ --force)。");
      process.exit(1);
    }
  }

  // 書く: 版のフォルダーを作り直し(使わなくなったファイルを残さない)、CSS・ファイルを置く
  rmSync(join(OUT, LP_WEB_FONT_VERSION), { recursive: true, force: true });
  mkdirSync(OUT, { recursive: true });
  for (const f of new Set(LP_STYLE_IDS.flatMap((s) => lpWebFaces(LP_WEB_PLAN[s])))) {
    const dir = join(process.cwd(), "public", lpWebFaceDir(f));
    mkdirSync(dir, { recursive: true });
    for (const [name, buf] of built.get(faceId(f))!.data) writeFileSync(join(dir, name), buf);
  }
  const styles: Manifest["styles"] = {};
  for (const style of LP_STYLE_IDS) {
    writeFileSync(join(OUT, `${LP_WEB_FONT_VERSION}-${style}.css`), styleCss[style]);
    styles[style] = { sha256: sha256(styleCss[style]), bytes: Buffer.byteLength(styleCss[style]) };
  }

  // ライセンス: 使うフォントの OFL.txt を、そのまま並べる
  const used = [...new Set(LP_STYLE_IDS.flatMap((s) => lpWebFaces(LP_WEB_PLAN[s]).map((f) => f.family)))].sort();
  const licensePath = join(OUT, "LICENSE.txt");
  const existing = existsSync(licensePath) ? readFileSync(licensePath, "utf8") : "";
  const oldDate = /retrieved (\d{4}-\d{2}-\d{2})/.exec(existing)?.[1];
  const sectionsOf = (date: string): string[] => [
    "Fonts used by the web pages of this site / このサイトのページが使うフォント",
    "",
    "Each font below is distributed under the SIL Open Font License, Version 1.1 (OFL).",
    "The font files are served from this site, unmodified, as distributed by Google Fonts.",
    "以下のフォントは SIL Open Font License 1.1 のもとで配布されています。フォントのファイルは、Google Fonts で配られている形のまま、このサイトから配信しています。",
    "",
    `Fonts: ${used.join(", ")}`,
    `Source of each licence text: https://github.com/google/fonts (ofl/<font>/OFL.txt), retrieved ${date}`,
  ];
  const texts: [string, string, string][] = [];
  for (const fam of used) {
    const dir = OFL_DIR[fam];
    if (!dir) throw new Error(`${fam}: OFL.txt の場所が未登録です`);
    const url = `https://raw.githubusercontent.com/google/fonts/main/ofl/${dir}/OFL.txt`;
    texts.push([fam, dir, (await (await get(url)).text()).replace(/\r\n/g, "\n").trimEnd()]);
  }
  const compose = (date: string) => {
    const sections = sectionsOf(date);
    for (const [fam, dir, text] of texts) sections.push("", "=".repeat(78), `${fam}`, `Source: https://github.com/google/fonts/blob/main/ofl/${dir}/OFL.txt`, "=".repeat(78), "", text);
    return sections.join("\n") + "\n";
  };
  // ライセンスの中身が前と同じなら、取得日も前のまま(動かすたびにファイルが変わらないように)
  const date = oldDate && compose(oldDate) === existing ? oldDate : TODAY;
  const licenseText = compose(date);
  writeFileSync(licensePath, licenseText);
  console.log(`LICENSE.txt: ${used.length} フォント`);

  // 取得元・ハッシュの一覧
  const faces: Manifest["faces"] = {};
  for (const id of [...built.keys()].sort()) faces[id] = built.get(id)!.face;
  const licenseSources = Object.fromEntries(used.map((fam) => [fam, `https://github.com/google/fonts/blob/main/ofl/${OFL_DIR[fam]}/OFL.txt`]));
  const manifest: Manifest = {
    version: LP_WEB_FONT_VERSION,
    faces,
    styles,
    license: { sha256: sha256(licenseText), bytes: Buffer.byteLength(licenseText), sources: licenseSources, retrieved: date },
  };
  writeFileSync(MANIFEST, JSON.stringify(manifest, null, 1) + "\n");
  console.log(`manifest.json: ${Object.keys(faces).length} フォント / ${Object.values(faces).reduce((n, f) => n + Object.keys(f.files).length, 0)} ファイル`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
