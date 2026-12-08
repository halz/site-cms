// Web フォントの取得元・ハッシュの一覧(scripts/fonts/manifest.json)と、置いたファイル(public/site-assets/fonts)が、一致していること。
// ファイル・CSS は 1 年の immutable キャッシュで配る(名前に版 LP_WEB_FONT_VERSION が入る)ので、版を上げずに中身が変わると、訪問者のブラウザーに残った古いものと食い違う。
// 中身を変えるなら、(1) 版を上げる (2) npm run fonts:build で manifest も作り直す(同じ版のまま上書きするのは、scripts/fonts/build.mts が止める)。このテストは、(2) を忘れた・手で直した場合に落ちる
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";
import { faceId, LP_FONT_LICENSE_PATH, LP_WEB_FONT_BASE, LP_WEB_FONT_VERSION, LP_WEB_PLAN, lpWebFaceDir, lpWebFaces, lpWebFontCssHref } from "../fonts";
import { LP_STYLE_IDS } from "../style";

type Manifest = {
  version: string;
  faces: Record<string, { cssUrl: string; retrieved: string; files: Record<string, { url: string; sha256: string; bytes: number }> }>;
  styles: Record<string, { sha256: string; bytes: number }>;
  license: { sha256: string; bytes: number; sources: Record<string, string>; retrieved: string };
};
const PUBLIC = join(__dirname, "../../../../public");
const FONT_DIR = join(PUBLIC, LP_WEB_FONT_BASE);
const manifest = JSON.parse(readFileSync(join(__dirname, "../../../../scripts/fonts/manifest.json"), "utf8")) as Manifest;
const sha = (p: string) => createHash("sha256").update(readFileSync(p)).digest("hex");

describe("取得元・ハッシュの一覧(scripts/fonts/manifest.json)", () => {
  it("版は、いまの版(LP_WEB_FONT_VERSION)と同じ。フォントは、読み込み一覧(LP_WEB_PLAN)の 1 本ずつ", () => {
    expect(manifest.version).toBe(LP_WEB_FONT_VERSION);
    const ids = [...new Set(LP_STYLE_IDS.flatMap((s) => lpWebFaces(LP_WEB_PLAN[s]).map(faceId)))].sort();
    expect(Object.keys(manifest.faces).sort()).toEqual(ids);
  });

  it("取得元(URL)・取得日がある。ファイルは Google Fonts の配信元(fonts.gstatic.com)、CSS は css2 API", () => {
    for (const [id, f] of Object.entries(manifest.faces)) {
      expect(f.cssUrl, id).toMatch(/^https:\/\/fonts\.googleapis\.com\/css2\?family=/);
      expect(f.retrieved, id).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      for (const [name, e] of Object.entries(f.files)) {
        expect(e.url, `${id}/${name}`).toMatch(/^https:\/\/fonts\.gstatic\.com\/s\/.+\.woff2$/);
        expect(e.sha256, `${id}/${name}`).toMatch(/^[0-9a-f]{64}$/);
      }
    }
  });

  it("置いたフォントのファイルは、一覧のとおり(1 本も増えない・減らない・中身が変わらない)", () => {
    const onDisk: string[] = [];
    const walk = (dir: string) => {
      for (const e of readdirSync(dir, { withFileTypes: true })) {
        const p = join(dir, e.name);
        if (e.isDirectory()) walk(p);
        else onDisk.push(relative(PUBLIC, p).split("\\").join("/"));
      }
    };
    walk(join(FONT_DIR, LP_WEB_FONT_VERSION));
    const listed: string[] = [];
    const bad: string[] = [];
    const faces = new Map(LP_STYLE_IDS.flatMap((s) => lpWebFaces(LP_WEB_PLAN[s])).map((f) => [faceId(f), f]));
    for (const f of faces.values()) {
      const dir = lpWebFaceDir(f);
      for (const [name, e] of Object.entries(manifest.faces[faceId(f)].files)) {
        const rel = `${dir}/${name}`.replace(/^\//, "");
        listed.push(rel);
        const abs = join(PUBLIC, rel);
        if (!existsSync(abs)) bad.push(`${rel}(無い)`);
        else if (sha(abs) !== e.sha256) bad.push(`${rel}(中身が違う。版を上げずに変えると、1 年キャッシュと食い違う)`);
      }
    }
    expect(bad).toEqual([]);
    expect(onDisk.sort()).toEqual(listed.sort());
  });

  it("スタイルごとの CSS・ライセンスの全文も、一覧のとおり", () => {
    for (const style of LP_STYLE_IDS) {
      const p = join(PUBLIC, lpWebFontCssHref(style));
      expect(sha(p), `${style} の CSS(版を上げずに変えると、1 年キャッシュと食い違う)`).toBe(manifest.styles[style].sha256);
      expect(readFileSync(p).length).toBe(manifest.styles[style].bytes);
    }
    expect(Object.keys(manifest.styles).sort()).toEqual([...LP_STYLE_IDS].sort());
    const lic = join(PUBLIC, LP_FONT_LICENSE_PATH);
    expect(sha(lic)).toBe(manifest.license.sha256);
    expect(Object.keys(manifest.license.sources).sort()).toEqual([...new Set(LP_STYLE_IDS.flatMap((s) => lpWebFaces(LP_WEB_PLAN[s]).map((f) => f.family)))].sort());
  });
});
