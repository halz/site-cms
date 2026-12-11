// 設定(settings テーブル)の控えと復元の共通部品(P9b 修正 1 の K3)。
// テストが書くかもしれない設定の key を全部、始める前に「あったか・値」で控え、終わりに必ず(途中で失敗しても)元へ戻す。
import { expect, openDb } from "./fixtures";

export type SavedSetting = { had: boolean; value: string | null };

/**
 * seo-check.spec.ts が書く(アプリ側の保存も含む)設定の key。ここに無い key を書く操作を足したら、ここへ足す。
 *  shop            … 店舗情報(店名・電話・住所・Instagram のアカウント)。テストが書く
 *  lp              … LP の設定(検索に載せる・確認用の文字・gbpCheck=Google の記録・adminOrigin・indexNowKey)。テストが書く。公開・記録でアプリも書く
 *  lp-site         … 共通のナビ・フッター。最初の公開(ページが 2 つ以上になる)でアプリが新しく作る
 *  lp-share-image  … シェア画像(自動で作る画像の設定)。設定の画面を開いて保存したときにアプリが書く
 *  permissions     … スタッフの権限。テストが書く
 */
export const SEO_CHECK_SETTING_KEYS = ["shop", "lp", "lp-site", "lp-share-image", "permissions"] as const;

/**
 * seo-ai-draft.spec.ts(P9c)が書く設定の key。SEO_CHECK_SETTING_KEYS に加えて:
 *  ai               … AI 連携の設定(LP の AI をオン・月の上限)。テストが書く
 *  lp-ai-fake       … 偽の AI の答えの指定(host/ai-fake.ts。サーバーが LP_AI_FAKE=1 のときだけ読む)。テストが書く
 *  lp-ai-fake-last  … 偽の AI が最後に受け取った文。偽の AI が書く
 */
export const AI_DRAFT_SETTING_KEYS = [...SEO_CHECK_SETTING_KEYS, "ai", "lp-ai-fake", "lp-ai-fake-last"] as const;

export async function readSetting(key: string): Promise<SavedSetting> {
  const c = await openDb();
  try {
    const r = await c.execute({ sql: "select value from settings where key = ?", args: [key] });
    return r.rows.length ? { had: true, value: String(r.rows[0].value) } : { had: false, value: null };
  } finally {
    c.close();
  }
}

export async function writeSetting(key: string, value: unknown): Promise<void> {
  const c = await openDb();
  try {
    await c.execute({ sql: "insert into settings (key, value) values (?, ?) on conflict(key) do update set value = excluded.value", args: [key, JSON.stringify(value)] });
  } finally {
    c.close();
  }
}

export async function restoreSetting(key: string, saved: SavedSetting): Promise<void> {
  const c = await openDb();
  try {
    if (saved.had) await c.execute({ sql: "insert into settings (key, value) values (?, ?) on conflict(key) do update set value = excluded.value", args: [key, saved.value] });
    else await c.execute({ sql: "delete from settings where key = ?", args: [key] });
  } finally {
    c.close();
  }
}

/** 全 key の控え(あったか・値)。始める前に 1 回 */
export async function takeBaseline<K extends string>(keys: readonly K[]): Promise<Record<K, SavedSetting>> {
  const out = {} as Record<K, SavedSetting>;
  for (const k of keys) out[k] = await readSetting(k);
  return out;
}

/** 復元の手順(1 key ごと)。runAll に渡すと、どれかが失敗しても全部走る。戻したあと、値まで読み直して同じか確かめる */
export function restoreSteps<K extends string>(keys: readonly K[], baseline: () => Record<K, SavedSetting> | null): [name: string, fn: () => Promise<void>][] {
  return keys.map((k): [string, () => Promise<void>] => [
    `設定 ${k} の復元`,
    async () => {
      const b = baseline();
      if (!b) return; // 控えを取る前に止まった(何も書いていない)
      await restoreSetting(k, b[k]);
      expect(await readSetting(k), `設定 ${k} が、始める前と同じに戻っている(あった・なかった、と値)`).toEqual(b[k]);
    },
  ]);
}
