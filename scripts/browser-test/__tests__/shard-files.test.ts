// CI の分割(scripts/browser-test/shard-files.mjs)の検査のテスト。本物のコマンドを、使い捨てのフォルダー(SHARD_DIR)で動かし、終了コードと文を確かめる
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";

const SCRIPT = join(__dirname, "..", "shard-files.mjs");
const roots: string[] = [];
afterAll(() => {
  for (const r of roots) rmSync(r, { recursive: true, force: true });
});

/** files = フォルダーに置く spec、shards = shards.json の中身 */
function run(files: string[], shards: Record<string, unknown>, args: string[]) {
  const dir = mkdtempSync(join(tmpdir(), "shard-files-test-"));
  roots.push(dir);
  for (const f of files) {
    mkdirSync(join(dir, f, ".."), { recursive: true });
    writeFileSync(join(dir, f), "");
  }
  writeFileSync(join(dir, "shards.json"), JSON.stringify({ _comment: "c", ...shards }));
  const r = spawnSync(process.execPath, [SCRIPT, ...args], { env: { ...process.env, SHARD_DIR: dir }, encoding: "utf8" });
  return { code: r.status, out: r.stdout.trim(), err: r.stderr.trim(), dir };
}
const ok = { "1": ["a.spec.ts", "sub/b.spec.ts"], "2": ["c.spec.ts"] };
const base = ["a.spec.ts", "sub/b.spec.ts", "c.spec.ts"];

describe("分割の検査(終了コード 1 と、分かる文)", () => {
  it("正しい分割: 終了コード 0。その分割のファイルだけを、1 行で(下のフォルダーも)", () => {
    const r = run(base, ok, ["1", "2"]);
    expect(r.code).toBe(0);
    expect(r.out).toBe(`${r.dir}/a.spec.ts ${r.dir}/sub/b.spec.ts`);
    expect(run(base, ok, ["2", "2"]).out).toMatch(/c\.spec\.ts$/);
  });
  it("追加漏れ: どの分割にも入っていない spec", () => {
    const r = run([...base, "d.spec.ts"], ok, ["1", "2"]);
    expect(r.code).toBe(1);
    expect(r.err).toContain("d.spec.ts が、どの分割にも入っていません");
  });
  it("二重登録: 2 つの分割に入っている spec", () => {
    const r = run(base, { "1": ["a.spec.ts", "sub/b.spec.ts"], "2": ["c.spec.ts", "a.spec.ts"] }, ["1", "2"]);
    expect(r.code).toBe(1);
    expect(r.err).toContain("a.spec.ts が、2 つの分割に入っています");
  });
  it("存在しないファイル", () => {
    const r = run(base, { "1": ["a.spec.ts", "sub/b.spec.ts", "zz.spec.ts"], "2": ["c.spec.ts"] }, ["1", "2"]);
    expect(r.code).toBe(1);
    expect(r.err).toContain("zz.spec.ts は存在しません");
  });
  it("分割の数の不一致(CI の数と shards.json の数)", () => {
    const r = run(base, ok, ["1", "3"]);
    expect(r.code).toBe(1);
    expect(r.err).toContain("CI の分割の数(3)と shards.json の数(2)が違います");
  });
  it("知らない番号", () => {
    const r = run(base, ok, ["5", "2"]);
    expect(r.code).toBe(1);
    expect(r.err).toContain("分割 5 はありません");
    const r2 = run(base, ok, []);
    expect(r2.code).toBe(1);
    expect(r2.err).toContain("分割 undefined はありません");
    expect(run(base, ok, ["toString", "2"]).code).toBe(1);
  });
  it("下のフォルダーの spec: shards.json に入れ忘れると、検査が止める(Playwright は再帰的に拾うので、黙って飛ばされない)", () => {
    const r = run(["a.spec.ts", "sub/deeper/zz.spec.ts", "c.spec.ts"], { "1": ["a.spec.ts"], "2": ["c.spec.ts"] }, ["1", "2"]);
    expect(r.code).toBe(1);
    expect(r.err).toContain("sub/deeper/zz.spec.ts が、どの分割にも入っていません");
  });
  it("下のフォルダーの spec を相対パスで入れれば通る。node_modules の下は、Playwright と同じく対象外", () => {
    const r = run([...base, "node_modules/x/y.spec.ts"], ok, ["1", "2"]);
    expect(r.code).toBe(0);
  });
  it("空の分割([]): 全件が流れてしまうので、失敗させる", () => {
    const r = run(base, { "1": ["a.spec.ts", "sub/b.spec.ts", "c.spec.ts"], "2": [] }, ["2", "2"]);
    expect(r.code).toBe(1);
    expect(r.err).toContain("分割 2 が空です");
    expect(r.out).toBe("");
    const r2 = run(base, { "1": ["a.spec.ts", "sub/b.spec.ts", "c.spec.ts"], "2": [] }, ["1", "2"]); // 空でない分割を取るときも、止まる
    expect(r2.code).toBe(1);
  });
  it("形の悪いファイル名(空白・記号・.. ・絶対パス・.spec.ts でない)は、失敗させる", () => {
    for (const bad of ["a b.spec.ts", "a;b.spec.ts", "a*.spec.ts", "$x.spec.ts", "../a.spec.ts", "/etc/a.spec.ts", "sub//a.spec.ts", "a.ts", ""]) {
      const r = run(base, { "1": ["a.spec.ts", "sub/b.spec.ts", bad], "2": ["c.spec.ts"] }, ["1", "2"]);
      expect(r.code, JSON.stringify(bad)).toBe(1);
      expect(r.err, JSON.stringify(bad)).toContain("の形ではありません");
    }
    const notString = run(base, { "1": ["a.spec.ts", "sub/b.spec.ts", 3], "2": ["c.spec.ts"] }, ["1", "2"]);
    expect(notString.code).toBe(1);
  });
  it("フォルダーにある spec の名前に空白があるときも、失敗させる", () => {
    const r = run([...base, "e f.spec.ts"], ok, ["1", "2"]);
    expect(r.code).toBe(1);
    expect(r.err).toContain("e f.spec.ts は、ファイル名に使えない字を含みます");
  });
  it("shards.json が壊れている・無い: 終了コード 1", () => {
    const dir = mkdtempSync(join(tmpdir(), "shard-files-test-"));
    roots.push(dir);
    const r = spawnSync(process.execPath, [SCRIPT, "1", "1"], { env: { ...process.env, SHARD_DIR: dir }, encoding: "utf8" });
    expect(r.status).toBe(1);
    expect(r.stderr).toContain("shards.json を読めません");
  });
  it("このリポジトリの本物の shards.json は、検査を通る", () => {
    const r = spawnSync(process.execPath, [SCRIPT, "1", String(Object.keys(JSON.parse(readFileSync("tests/browser/shards.json", "utf8"))).filter((k) => k !== "_comment").length)], { encoding: "utf8" });
    expect(r.status, r.stderr).toBe(0);
    expect(r.stdout.trim().length).toBeGreaterThan(0);
  });
});
