// 後片付けの共通の道具(P9a・修正 4)。seo.spec.ts と seo-og.spec.ts が使う。
import { openDb } from "./fixtures";

/** 後片付けの手順を、途中の確認が失敗しても最後まで全部走らせる。失敗は集めて、全部済んだあとに 1 回だけ投げる */
export async function runAll(steps: [name: string, fn: () => Promise<void>][]): Promise<void> {
  const errors: string[] = [];
  for (const [name, fn] of steps) {
    try {
      await fn();
    } catch (e) {
      errors.push(`【${name}】${e instanceof Error ? e.message : String(e)}`);
    }
  }
  if (errors.length) throw new Error(`後片付けの確認が失敗した(手順は最後まで走らせた):\n${errors.join("\n")}`);
}

const TABLES = ["lp_pages", "lp_page_versions", "lp_assets", "settings"] as const;
/** ページ(下書き・公開版・公開日時)・版の履歴・素材・設定の全部を、行ごと 1 つの文字にする。前後が「全部同じ」かを比べるのに使う */
export async function dumpDb(): Promise<string> {
  const c = await openDb();
  try {
    const out: Record<string, unknown[]> = {};
    for (const t of TABLES) {
      const r = await c.execute(`select * from ${t} order by rowid`);
      out[t] = r.rows.map((row) => Object.fromEntries(r.columns.map((k) => [k, row[k as never] ?? null])));
    }
    return JSON.stringify(out, (_k, v: unknown) => (v instanceof ArrayBuffer ? Buffer.from(v).toString("hex") : ArrayBuffer.isView(v) ? Buffer.from(v.buffer, v.byteOffset, v.byteLength).toString("hex") : v));
  } finally {
    c.close();
  }
}

/** 既存のページ(公開済み・版の履歴・素材つき)を 1 件置く。前後の比べで、消えない・変わらないことを見るための目印 */
export async function plantExisting(slug: string): Promise<number> {
  const c = await openDb();
  try {
    const doc = JSON.stringify({ v: 1, sections: [], note: "既存のページ" });
    const r = await c.execute({ sql: "insert into lp_pages (title, slug, is_home, draft, published, published_at, updated_at) values (?, ?, 0, ?, ?, ?, ?)", args: ["既存のページ", slug, doc, doc, "2025-01-02T03:04:05.000Z", "2025-02-03T04:05:06.000Z"] });
    const id = Number(r.lastInsertRowid);
    await c.execute({ sql: "insert into lp_page_versions (page_id, doc, actor, kind, created_at) values (?, ?, 'owner', 'publish', ?)", args: [id, doc, "2025-01-02T03:04:05.000Z"] });
    await c.execute({ sql: "insert into lp_assets (id, page_id, content_type, size, data, created_at) values (?, ?, 'image/png', 3, ?, ?)", args: [`existing-${slug}`, id, Buffer.from([1, 2, 3]), "2025-01-02T03:04:05.000Z"] });
    return id;
  } finally {
    c.close();
  }
}
