// P10(SNS・動画 / SNS・連絡先)のブラウザテスト(sns.spec.ts・sns-card.spec.ts)の共通部品。
// 外部の通信: テストは「外のサービス」へ本当には出ない。fixtures.ts の blocked(context.route)が、localhost 以外を全部ふさぎ、試みがあればテストを失敗にする。
// ここの fakeExternals は、ページに限って決まった 6 つのホストだけ「偽の応答」を返す(スクリプト・iframe の中身)。
// 偽の応答を返すホストと、その中の道(path)は決め打ち。それ以外のホスト → context 側でふさがれてテストが失敗する。決めた道以外(同じホストの別の道)→ stray に残り、各テストが空であることを確かめる。
import type { Page } from "@playwright/test";
import { normalizeLpDoc } from "@/lp/core/doc";
import { openDb } from "./fixtures";

/** 設定(settings)に触るテストが、始める前に控えて終わりに戻す key(settings-baseline.ts の takeBaseline に渡す) */
export const SNS_SETTING_KEYS = ["lp", "lp-site", "lp-line-qr", "shop", "permissions"] as const;

/** 項目の URL(架空のアカウント・架空の ID) */
export const URLS = {
  x: "https://x.com/sample_shop/status/1234567890123456789",
  instagram: "https://www.instagram.com/p/Cabc123XYZ_/",
  youtube: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
  tiktok: "https://www.tiktok.com/@sample.shop/video/7234567890123456789",
  facebook: "https://www.facebook.com/sample.shop",
  threads: "https://www.threads.com/@sample.shop/post/Cabc123XYZ_",
} as const;

export type Item = { kind: string; url: string; title: string };
export const item = (kind: keyof typeof URLS, title = ""): Item => ({ kind, url: URLS[kind], title });

/** 画面の外(近づくまで読まない)に押し下げるための、背の高い FAQ(質問と答えが長い) */
export const SPACER = (id: string) => ({
  id,
  type: "faq",
  props: {
    heading: "よくあるご質問",
    items: Array.from({ length: 8 }, (_, i) => ({ q: `質問 ${i + 1}: ご利用の前に知っておくとよいことは何ですか?`, a: "お店の営業時間・ご予約の方法・お支払いの方法・駐車場の有無など、ご来店の前に確かめておくと安心なことを、順にご案内します。ご不明な点は、お電話でもお気軽にどうぞ。".repeat(2) })),
  },
});

/** SNS・動画のセクションを 1 つ持つページの中身。spacer = 先頭に背の高いセクションを足す(近づくまで読まない動きを確かめる用) */
export function snsDoc(variant: "cards" | "links" | "feature", items: Item[], opts: { spacer?: boolean; heading?: string } = {}) {
  return normalizeLpDoc({
    meta: { title: "", description: "" },
    sections: [
      { id: "h1", type: "hero", props: { title: "テスト店のご案内" } },
      ...(opts.spacer ? [SPACER("sp1"), SPACER("sp2")] : []),
      { id: "sns1", type: "sns", variant, props: { eyebrow: "", heading: opts.heading ?? "SNS・動画", lead: "", items } },
    ],
  });
}

/** ページを 1 件、公開済みで入れる(同じ URL 名があれば、上書きも削除もせず失敗する)。作った id は created に足す(終わりに、その id だけを消す) */
export async function insertPage(created: number[], slug: string, title: string, doc: object, published = true): Promise<number> {
  const c = await openDb();
  try {
    const taken = await c.execute({ sql: "select id from lp_pages where slug = ?", args: [slug] });
    if (taken.rows.length) throw new Error(`URL 名「${slug}」のページが、すでにある。上書きも削除もしない(前の実行が途中で止まったのなら、そのページを手で消す)`);
    const r = await c.execute({
      sql: "insert into lp_pages (title, slug, is_home, draft, published, published_at, updated_at) values (?, ?, 0, ?, ?, ?, ?)",
      args: [title, slug, JSON.stringify(doc), published ? JSON.stringify(doc) : null, published ? "2026-03-04T05:06:07.000Z" : null, new Date().toISOString()],
    });
    const id = Number(r.lastInsertRowid);
    created.push(id);
    return id;
  } finally {
    c.close();
  }
}

/** 始める前の最大の監査ログ id(これより後の、決まった種類の記録だけが、このテストの分) */
export async function maxAuditId(): Promise<number> {
  const c = await openDb();
  try {
    const r = await c.execute("select coalesce(max(id), 0) as m from audit_logs");
    return Number(r.rows[0].m);
  } finally {
    c.close();
  }
}
/** このテストの分(始める前の最大の id より後)の、決まった動作の監査ログだけを消す。控えがまだ無い(null)ときは、何も消さない */
export async function dropAuditRows(floor: number | null, action: string) {
  if (floor === null) return;
  const c = await openDb();
  try {
    await c.execute({ sql: "delete from audit_logs where id > ? and action = ?", args: [floor, action] });
  } finally {
    c.close();
  }
}

/** 作ったページだけを消す(id で。前方一致のまとめ消しはしない) */
export async function deletePages(ids: number[]) {
  const c = await openDb();
  try {
    for (const id of ids) {
      await c.execute({ sql: "delete from lp_page_versions where page_id = ?", args: [id] });
      await c.execute({ sql: "delete from lp_assets where page_id = ?", args: [id] });
      await c.execute({ sql: "delete from lp_pages where id = ?", args: [id] });
    }
  } finally {
    c.close();
  }
}

// ---- 偽の外部 ----
const FAKE_FRAME = `<!doctype html><meta charset="utf-8"><title>fake</title><p>fake</p>`;
const FRAME_JS = `function(){var f=document.createElement("iframe");f.title="fake";f.srcdoc="<p>fake</p>";return f}`;
const FAKE_JS: Record<string, string> = {
  "platform.twitter.com/widgets.js": `window.twttr={widgets:{load:function(el){el.querySelectorAll("blockquote.twitter-tweet").forEach(function(q){q.parentNode.replaceChild((${FRAME_JS})(),q)})}}};`,
  "www.instagram.com/embed.js": `window.instgrm={Embeds:{process:function(){document.querySelectorAll("blockquote.instagram-media").forEach(function(q){q.parentNode.replaceChild((${FRAME_JS})(),q)})}}};`,
  "www.threads.com/embed.js": `document.querySelectorAll("blockquote.text-post-media").forEach(function(q){q.parentNode.replaceChild((${FRAME_JS})(),q)});`,
  "connect.facebook.net/ja_JP/sdk.js": `window.FB={XFBML:{parse:function(el){el.querySelectorAll(".fb-page").forEach(function(d){d.appendChild((${FRAME_JS})())})}}};`,
};
const FAKE_FRAME_PATHS = [/^www\.youtube\.com\/embed\/[A-Za-z0-9_-]{11}$/, /^www\.tiktok\.com\/player\/v1\/\d+$/];

export type Fakes = {
  /** 偽の応答を返したリクエスト(ホスト + 道。? と # は除く) */
  seen: string[];
  /** 決めた道以外へのリクエスト(あってはならない) */
  stray: string[];
};

/**
 * このページに限り、外部の 6 つのホストへのリクエストへ偽の応答を返す。hold = 応答を返さずに止める(読み込みが終わらない状態)・abort = 失敗させる(ホスト名で指す)。
 * 「別のホスト」へのリクエストは fallback(= context 側のふさぎ。試みがあればテストが失敗する)
 */
export async function fakeExternals(page: Page, opts: { hold?: string[]; abort?: string[] } = {}): Promise<Fakes> {
  const f: Fakes = { seen: [], stray: [] };
  await page.route("**/*", async (route) => {
    const u = new URL(route.request().url());
    const key = `${u.hostname}${u.pathname}`;
    const known = Object.keys(FAKE_JS).some((k) => k.startsWith(`${u.hostname}/`)) || /^www\.(youtube|tiktok)\.com$/.test(u.hostname);
    if (!known) return route.fallback();
    f.seen.push(key);
    if (opts.abort?.includes(u.hostname)) return route.abort();
    if (opts.hold?.includes(u.hostname)) return; // 応答を返さない(読み込みが終わらない)
    if (FAKE_JS[key]) return route.fulfill({ status: 200, contentType: "application/javascript", body: FAKE_JS[key] });
    if (FAKE_FRAME_PATHS.some((re) => re.test(key))) return route.fulfill({ status: 200, contentType: "text/html", body: FAKE_FRAME });
    f.stray.push(key);
    return route.fulfill({ status: 404, contentType: "text/plain", body: "no" });
  });
  return f;
}
