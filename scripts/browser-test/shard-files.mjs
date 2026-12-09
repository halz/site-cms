// CI の browser ジョブの分割(tests/browser/shards.json)で、指定した番号の分割に入る spec ファイルを 1 行で出力する。
// 使い方: node scripts/browser-test/shard-files.mjs 2 4(2 番目の分割 / 全部で 4 つ)  →   tests/browser/direct-fixes.spec.ts tests/browser/input.spec.ts ...
// どの分割にも入っていない spec・2 つの分割に入っている spec・存在しない spec があれば、失敗して止まる(テストが黙って抜けるのを防ぐ)。
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const dir = "tests/browser";
const { _comment, ...shards } = JSON.parse(readFileSync(join(dir, "shards.json"), "utf8"));
const onDisk = readdirSync(dir).filter((f) => f.endsWith(".spec.ts")).sort();
const assigned = Object.values(shards).flat();

const problems = [];
for (const f of onDisk) {
  const n = assigned.filter((a) => a === f).length;
  if (n === 0) problems.push(`${f} が、どの分割にも入っていません`);
  if (n > 1) problems.push(`${f} が、${n} つの分割に入っています`);
}
for (const f of assigned) if (!onDisk.includes(f)) problems.push(`${f} は存在しません`);

const want = process.argv[2];
const total = process.argv[3]; // CI の matrix の数。shards.json の数と違えば、流されない分割ができてしまうので止める
if (total !== undefined && Number(total) !== Object.keys(shards).length) {
  problems.push(`CI の分割の数(${total})と shards.json の数(${Object.keys(shards).length})が違います`);
}
if (!(want in shards)) problems.push(`分割 ${want} はありません(${Object.keys(shards).join(", ")})`);
if (problems.length) {
  console.error(`tests/browser/shards.json を直してください:\n- ${problems.join("\n- ")}`);
  process.exit(1);
}
console.log(shards[want].map((f) => `${dir}/${f}`).join(" "));
