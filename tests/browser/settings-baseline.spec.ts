// 設定の控えと復元(settings-baseline.ts)が、seo-check.spec.ts の後片付けとして働くことの確かめ(P9b 修正 1 の K3)。
//  ・始める前に設定が「無かった」key ・「値があった」key ・途中で後片付けの手順が失敗したときも、終わったあとは全部の key が前と同じ(あったか・値)
// このテスト自身も、settings テーブルの全部の行を控えて、成功・失敗のどちらでも終わりに戻す。
import { expect, openDb, test } from "./fixtures";
import { readSetting, restoreSteps, SEO_CHECK_SETTING_KEYS as KEYS, takeBaseline, writeSetting } from "./settings-baseline";
import { runAll } from "./teardown";

type Row = { key: string; value: string };
async function dumpAll(): Promise<Row[]> {
  const c = await openDb();
  try {
    const r = await c.execute("select key, value from settings order by key");
    return r.rows.map((x) => ({ key: String(x.key), value: String(x.value) }));
  } finally {
    c.close();
  }
}
async function restoreAll(rows: Row[]) {
  const c = await openDb();
  try {
    await c.execute("delete from settings");
    for (const r of rows) await c.execute({ sql: "insert into settings (key, value) values (?, ?)", args: [r.key, r.value] });
  } finally {
    c.close();
  }
}
async function removeKeys() {
  const c = await openDb();
  try {
    for (const k of KEYS) await c.execute({ sql: "delete from settings where key = ?", args: [k] });
  } finally {
    c.close();
  }
}
const snapshot = async () => Object.fromEntries(await Promise.all(KEYS.map(async (k) => [k, await readSetting(k)])));

let all: Row[] = [];
test.beforeAll(async () => {
  all = await dumpAll();
});
test.afterAll(async () => {
  await restoreAll(all);
  expect(await dumpAll(), "設定のテーブルが、始める前と同じに戻っている").toEqual(all);
});

const scribble = async () => {
  for (const k of KEYS) await writeSetting(k, { scribbled: k });
};

test.describe("設定の控えと復元", () => {
  test("始める前に無かった key: 書いても、終わりには無い", async () => {
    await removeKeys();
    const before = await snapshot();
    expect(KEYS.every((k) => !before[k].had)).toBe(true);
    const b = await takeBaseline(KEYS);
    await scribble();
    await runAll(restoreSteps(KEYS, () => b));
    expect(await snapshot()).toEqual(before);
  });

  test("値があった key: 書き換えても、終わりには元の値", async () => {
    for (const k of KEYS) await writeSetting(k, { original: k, n: [1, 2, 3] });
    const before = await snapshot();
    expect(KEYS.every((k) => before[k].had)).toBe(true);
    const b = await takeBaseline(KEYS);
    await scribble();
    await runAll(restoreSteps(KEYS, () => b));
    expect(await snapshot()).toEqual(before);
  });

  test("一部だけあった key: あったものは値が、無かったものは無いまま", async () => {
    await removeKeys();
    await writeSetting("lp", { gbpCheck: { at: "2026-01-02T03:04:05.000Z", key: "k", none: true }, indexable: true });
    await writeSetting("permissions", { staffCanEditLp: false });
    const before = await snapshot();
    const b = await takeBaseline(KEYS);
    await scribble();
    await runAll(restoreSteps(KEYS, () => b));
    expect(await snapshot()).toEqual(before);
  });

  test("後片付けの途中の手順が失敗しても、全部の key が元へ戻る(失敗は最後に 1 回だけ投げる)", async () => {
    await removeKeys();
    for (const k of KEYS.slice(0, 3)) await writeSetting(k, { original: k });
    const before = await snapshot();
    const b = await takeBaseline(KEYS);
    await scribble();
    const failing: [string, () => Promise<void>][] = [["途中で失敗する手順", async () => Promise.reject(new Error("わざと失敗"))]];
    const steps = restoreSteps(KEYS, () => b);
    // 失敗する手順を、復元の手順の間に挟む
    const mixed = [steps[0], failing[0], ...steps.slice(1, 3), failing[0], ...steps.slice(3)];
    await expect(runAll(mixed)).rejects.toThrow(/わざと失敗/);
    expect(await snapshot()).toEqual(before);
  });

  test("控えを取る前に止まったとき(控えが無い)は、何も書き換えない", async () => {
    await removeKeys();
    await writeSetting("shop", { keep: true });
    const before = await snapshot();
    await runAll(restoreSteps(KEYS, () => null));
    expect(await snapshot()).toEqual(before);
  });
});
