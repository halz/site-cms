// CI の browser ジョブの分割(tests/browser/shards.json)で、指定した番号の分割に入る spec ファイルを 1 行で出力する。
// 使い方: node scripts/browser-test/shard-files.mjs 2 4(2 番目の分割 / 全部で 4 つ)  →   tests/browser/direct-fixes.spec.ts tests/browser/input.spec.ts ...
// 失敗して止まる(終了コード 1。テストが黙って抜ける・全件が流れるのを防ぐ):
//  ・どの分割にも入っていない spec・2 つの分割に入っている spec・存在しない spec
//  ・分割の配列が空(空の行が出ると、test:browser にファイルを渡さず、その分割で全件が流れる)
//  ・ファイル名の形が悪い(空白など。CI のシェルで複数の引数に割れる)
//  ・CI の分割の数と shards.json の数の食い違い・知らない番号
// spec は tests/browser の下を、Playwright(playwright.config.ts の testMatch: **/*.spec.ts)と同じ範囲で、下のフォルダーも含めて探す。
// shards.json の名前は tests/browser からの相対パス(下のフォルダーは sub/a.spec.ts のように書く)。
// テストのために、探す場所は環境変数 SHARD_DIR で変えられる(既定は tests/browser)。
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const dir = process.env.SHARD_DIR || "tests/browser";

/** dir の下の *.spec.ts を、dir からの相対パス(/ 区切り)で。Playwright の既定どおり node_modules の下は除く */
function findSpecs(base, rel = "") {
  const out = [];
  for (const e of readdirSync(join(base, rel), { withFileTypes: true })) {
    const p = rel ? `${rel}/${e.name}` : e.name;
    if (e.isDirectory()) {
      if (e.name !== "node_modules") out.push(...findSpecs(base, p));
    } else if (e.name.endsWith(".spec.ts")) out.push(p);
  }
  return out.sort();
}

// 使ってよい字: 英数字・. _ -(フォルダーの区切りは /)。空白・* ? [ ] ( ) $ ` ' " \ ; & | < > ~ ! # など、シェルや Playwright の絞り込み(正規表現)で意味を持つ字は使わない
const SAFE_NAME = /^[A-Za-z0-9._-]+(\/[A-Za-z0-9._-]+)*\.spec\.ts$/;
const badName = (f) => typeof f !== "string" || !SAFE_NAME.test(f) || f.split("/").some((s) => s === "." || s === "..");

const problems = [];
let shards;
try {
  shards = Object.fromEntries(Object.entries(JSON.parse(readFileSync(join(dir, "shards.json"), "utf8"))).filter(([k]) => k !== "_comment"));
} catch (e) {
  console.error(`${join(dir, "shards.json")} を読めません: ${e.message}`);
  process.exit(1);
}
const onDisk = findSpecs(dir);

for (const f of onDisk) if (badName(f)) problems.push(`${f} は、ファイル名に使えない字を含みます(使えるのは英数字と . _ - だけ。空白などは、CI で複数の引数に割れます)`);
for (const [n, list] of Object.entries(shards)) {
  if (!Array.isArray(list) || list.length === 0) problems.push(`分割 ${n} が空です(空の分割は、test:browser にファイルが渡らず、全件が流れてしまいます。ファイルを入れるか、分割の数を減らしてください)`);
  else for (const f of list) if (badName(f)) problems.push(`分割 ${n} の ${JSON.stringify(f)} は、spec のパス(tests/browser からの相対。英数字と . _ - と / だけ、末尾は .spec.ts)の形ではありません`);
}
const assigned = Object.values(shards).flatMap((l) => (Array.isArray(l) ? l : []));
for (const f of onDisk.filter((f) => !badName(f))) {
  const n = assigned.filter((a) => a === f).length;
  if (n === 0) problems.push(`${f} が、どの分割にも入っていません`);
  if (n > 1) problems.push(`${f} が、${n} つの分割に入っています`);
}
for (const f of new Set(assigned)) if (!badName(f) && !onDisk.includes(f)) problems.push(`${f} は存在しません`);

const want = process.argv[2];
const total = process.argv[3]; // CI の matrix の数。shards.json の数と違えば、流されない分割ができてしまうので止める
if (total !== undefined && Number(total) !== Object.keys(shards).length) {
  problems.push(`CI の分割の数(${total})と shards.json の数(${Object.keys(shards).length})が違います`);
}
if (!Object.hasOwn(shards, want)) problems.push(`分割 ${want} はありません(${Object.keys(shards).join(", ")})`);
if (problems.length) {
  console.error(`tests/browser/shards.json を直してください:\n- ${problems.join("\n- ")}`);
  process.exit(1);
}
console.log(shards[want].map((f) => `${dir}/${f}`).join(" "));
