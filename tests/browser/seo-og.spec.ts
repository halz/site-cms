// 自動で作るシェア画像(P9a・修正 2)を、本物の画像で確かめる(spec/p9a-fix2.md の 3 章の 15 通り):
//  ・店名 60 字・キャッチコピー 90 字まで、全部の字が画像に入る(超えた分は「…」)。文字が画像の端・上下の行に重ならない
//  ・é・𠮷・髙・﨑・記号が出る。絵文字だけが除かれる。店名に描けない字があれば画像を作らない(404・twitter:card は summary)
// 画像の文字は機械で読めない。代わりに、画像のインク(背景と違う画素)を行ごとの帯に分け、(1) 帯の数が行数と同じ、
// (2) 各行の右端が、書体の字の幅から求めた長さと合う(字が消えていれば短くなる)、(3) 画像の端に出ない、を測る。目で見る画像は P9A_SHOTS に出す。
// 触る設定(lp・shop)は、終わりに元へ戻す。このテストが作ったページ(URL 名 p9a-og-実行ごとの印-番号)は、作ったときの id だけを消す(前方一致のまとめ消しはしない。
// 同じ文字(p9a-og-)で始まる既存のページは、始める前と終わりで 1 字も変わらない。最後のテストと afterAll で確かめる)。共有のホーム用ページには触らない。外へは通信しない
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { inflateSync } from "node:zlib";
import type { Page } from "@playwright/test";
import { layoutOg, OG_HEIGHT, OG_WIDTH, ogText } from "@/lp/core/seo-og";
import { parseWoff } from "@/lp/server/og/woff";
import { normalizeLpDoc } from "@/lp/core/doc";
import { expect, openDb, test } from "./fixtures";
import { dumpDb, plantExisting, runAll } from "./teardown";

const SHOTS = process.env.P9A_SHOTS ?? "";
// 公開ページのデータは 60 秒キャッシュされる(店名は shop 設定から来る)ので、1 通りごとに別の URL 名のページを使い、毎回「初めての読み込み」にする
// 実行ごとの印(TAG)を URL 名に入れ、既存のページの URL 名と重ならないようにする
const TAG = Math.random().toString(36).slice(2, 8);
const slugOf = (id: string) => `p9a-og-${TAG}-${id}`;
const font = parseWoff(readFileSync(join(process.cwd(), "src/lp/server/og/NotoSansJP-Bold-subset.woff")));

/** PNG(8 ビット RGBA・RGB・インターレースなし)を、画素の並びに戻す */
function decodePng(png: Buffer): { w: number; h: number; ch: number; px: Uint8Array } {
  let off = 8;
  let w = 0;
  let h = 0;
  let ch = 4;
  const idat: Buffer[] = [];
  while (off < png.length) {
    const len = png.readUInt32BE(off);
    const type = png.toString("latin1", off + 4, off + 8);
    const body = png.subarray(off + 8, off + 8 + len);
    if (type === "IHDR") {
      w = body.readUInt32BE(0);
      h = body.readUInt32BE(4);
      expect(body[8], "ビット深度").toBe(8);
      ch = body[9] === 6 ? 4 : body[9] === 2 ? 3 : 0;
      expect(ch, "色の形式(RGBA か RGB)").toBeGreaterThan(0);
      expect(body[12], "インターレースなし").toBe(0);
    } else if (type === "IDAT") idat.push(body);
    off += 12 + len;
  }
  const raw = inflateSync(Buffer.concat(idat));
  const stride = w * ch;
  const px = new Uint8Array(h * stride);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)];
    for (let x = 0; x < stride; x++) {
      const v = raw[y * (stride + 1) + 1 + x];
      const a = x >= ch ? px[y * stride + x - ch] : 0;
      const b = y > 0 ? px[(y - 1) * stride + x] : 0;
      const c = x >= ch && y > 0 ? px[(y - 1) * stride + x - ch] : 0;
      let r = v;
      if (f === 1) r = v + a;
      else if (f === 2) r = v + b;
      else if (f === 3) r = v + ((a + b) >> 1);
      else if (f === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - b);
        const pc = Math.abs(p - c);
        r = v + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c);
      }
      px[y * stride + x] = r & 255;
    }
  }
  return { w, h, ch, px };
}

type Band = { top: number; bottom: number; left: number; right: number };
/** 背景(#faf7f2)と違う画素のある行を、続きごとの帯にする。左の帯(x < 24)は除く */
function inkBands(img: ReturnType<typeof decodePng>): Band[] {
  const bg = [0xfa, 0xf7, 0xf2];
  const bands: Band[] = [];
  let cur: Band | null = null;
  for (let y = 0; y < img.h; y++) {
    let l = -1;
    let r = -1;
    for (let x = 24; x < img.w; x++) {
      const i = (y * img.w + x) * img.ch;
      if (Math.abs(img.px[i] - bg[0]) + Math.abs(img.px[i + 1] - bg[1]) + Math.abs(img.px[i + 2] - bg[2]) > 60) {
        if (l < 0) l = x;
        r = x;
      }
    }
    if (l >= 0) {
      if (!cur) cur = { top: y, bottom: y, left: l, right: r };
      else {
        cur.bottom = y;
        cur.left = Math.min(cur.left, l);
        cur.right = Math.max(cur.right, r);
      }
    } else if (cur) {
      bands.push(cur);
      cur = null;
    }
  }
  if (cur) bands.push(cur);
  return bands;
}

const lineWidth = (line: string, size: number) => Array.from(line).reduce((s, ch) => s + font.widthOf(ch.codePointAt(0)!) * size, 0);
/** 字の枠の中で、インクが左に寄る字(句読点・閉じかっこ)で終わる行は、右端の許す差を広げる */
const SPARSE_END = new Set(Array.from("、。，．」』）】〉》…・'’”,.)"));

const NAME_CJK60 = "漢字かな交じりの店名".repeat(6);
const SHORT = "ロタ美容室";
const CASES: { id: string; label: string; name: string; catchphrase?: string; expect?: "no-image" | "name-only" }[] = [
  { id: "01", label: "英語 44 字(最後の Store まで)", name: "Beauty Salon Lumiere Omotesando Aoyama Store" },
  { id: "02", label: "英語 73 字(60 字で「…」)", name: "Hair Salon Lumiere Omotesando Main Store QA fictional shop long name test" },
  { id: "03", label: "かな 55 字(全部)", name: "あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほまみむめもやゆよらりるれろわをんアイウエオカキクケ" },
  { id: "04", label: "漢字・かな 60 字ちょうど(「…」なし)", name: NAME_CJK60 },
  { id: "05", label: "混ざった 54 字(全部)", name: "ヘアサロン・ルミエール表参道 本店 Hair&Spa 2nd Avenue QA架空ストア長い名前のテスト用" },
  { id: "06", label: "空白の無い英数字 60 字(折り返す)", name: "ab12cd34ef".repeat(6) },
  { id: "07", label: "é が出る", name: "Café Beauté 架空" },
  { id: "08", label: "𠮷 が出る", name: "𠮷田ヘアー(架空)" },
  { id: "09", label: "絵文字だけが除かれる(髙・﨑・é は出る)", name: "髙橋﨑商店 ABC-123 café 🍰" },
  { id: "10", label: "書体に無い字(タイ文字)を含む店名 → 画像を作らない", name: "Hair Salon ก 架空", expect: "no-image" },
  { id: "11", label: "いま正しく出ている短い名前(見た目が変わらない)", name: "ビューティーサロン ルミエール 表参道青山店" },
  { id: "12", label: "短い店名 + キャッチコピー 90 字ちょうど", name: SHORT, catchphrase: "季節の移ろいを感じる、静かで落ち着いた時間をお届けします。".repeat(3).slice(0, 90) },
  { id: "13", label: "60 字の店名 + キャッチコピー 90 字", name: NAME_CJK60, catchphrase: "髪も心も、ほどける場所。駅前の小さな美容室で、ていねいなカットとカラーをご用意しています。".repeat(2).slice(0, 90) },
  { id: "14", label: "短い店名 + キャッチコピー 120 字(90 字で「…」)", name: SHORT, catchphrase: "季節の移ろいを感じる、静かで落ち着いた時間をお届けします。".repeat(4).slice(0, 120) },
  { id: "15", label: "短い店名 + 描けない字を含むキャッチコピー(店名だけ)", name: SHORT, catchphrase: "静かな時間をกお届けします", expect: "name-only" },
];

type Saved = { had: boolean; value: string | null };
/** 準備と後片付けの 1 回分の状態。準備がどこまで進んだか(何を控え、何を作ったか)を覚え、後片付けは進んだ分だけを戻す */
type Run = { saved: Saved | null; savedShop: Saved | null; baseLp: Record<string, unknown>; baseShop: Record<string, unknown>; createdIds: number[]; markerId: number; othersBefore: string | null };
const newRun = (): Run => ({ saved: null, savedShop: null, baseLp: {}, baseShop: {}, createdIds: [], markerId: 0, othersBefore: null });
const R = newRun(); // このファイル全体の準備・後片付けの状態
// 設定 lp(サイトの説明など)と shop(店名。公開ページの店名はここから来る。長さの上限なし)を触る。終わりに元へ戻す
async function setLp(name: string, siteDescription: string) {
  const c = await openDb();
  try {
    await c.execute({ sql: "insert into settings (key, value) values ('lp', ?) on conflict(key) do update set value = excluded.value", args: [JSON.stringify({ ...R.baseLp, siteName: "", siteDescription, indexable: true, shareImage: null, shareImageWidth: 0, shareImageHeight: 0 })] });
    await c.execute({ sql: "insert into settings (key, value) values ('shop', ?) on conflict(key) do update set value = excluded.value", args: [JSON.stringify({ ...R.baseShop, shopName: name })] });
  } finally {
    c.close();
  }
}
const MARKER_SLUG = `p9a-og-existing-${TAG}`;
async function insertPage(c: Awaited<ReturnType<typeof openDb>>, title: string, slug: string, doc: string): Promise<number> {
  const r = await c.execute({ sql: "insert into lp_pages (title, slug, is_home, draft, published, published_at, updated_at) values (?, ?, 0, ?, ?, ?, ?)", args: [title, slug, doc, doc, "2026-03-04T05:06:07.000Z", "2026-03-04T05:06:07.000Z"] });
  return Number(r.lastInsertRowid);
}
async function dropCreated(ids: number[]) {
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
/** この回が作ったもの以外の、p9a-og- で始まるページ(既存のページと、目印のページ)を、行ごと文字にする */
async function othersSnapshot(run: Run): Promise<string> {
  const c = await openDb();
  try {
    const r = await c.execute("select * from lp_pages where slug like 'p9a-og-%' order by id");
    return JSON.stringify(r.rows.filter((row) => !run.createdIds.includes(Number(row.id))).map((row) => ({ ...row })));
  } finally {
    c.close();
  }
}
const readSetting = async (c: Awaited<ReturnType<typeof openDb>>, key: string): Promise<Saved> => {
  const r = await c.execute({ sql: "select value from settings where key = ?", args: [key] });
  return r.rows.length ? { had: true, value: String(r.rows[0].value) } : { had: false, value: null };
};

/** 準備。何かを作る前に、使う URL 名がまだ空いているか確かめる(重なっていたら、何も作らず・何も変えずに失敗する)。failAtEnd は、途中で落ちた状態を作る確かめ用 */
async function prepare(run: Run, slugs: string[], markerSlug: string, opts: { failAtEnd?: boolean } = {}): Promise<void> {
  const c = await openDb();
  try {
    for (const slug of [markerSlug, ...slugs]) {
      const taken = await c.execute({ sql: "select id from lp_pages where slug = ?", args: [slug] });
      if (taken.rows.length) throw new Error(`URL 名「${slug}」のページが、すでにある。上書きも削除もしない(前の実行が途中で止まったのなら、そのページを手で消す)`);
    }
    run.saved = await readSetting(c, "lp");
    run.baseLp = run.saved.value ? (JSON.parse(run.saved.value) as Record<string, unknown>) : {};
    run.savedShop = await readSetting(c, "shop");
    run.baseShop = run.savedShop.value ? (JSON.parse(run.savedShop.value) as Record<string, unknown>) : {};
    // メインビジュアルの無いページ(キャッチコピーはサイトの説明から取る)
    const doc = JSON.stringify(normalizeLpDoc({ sections: [{ id: "t", type: "text", props: {} }] }));
    // 目印: 「p9a-og-」で始まる既存のページ(このテストの対象ではない)。終わりに行ごと同じで残っていることを確かめてから消す
    run.markerId = await insertPage(c, "p9a og 既存の目印", markerSlug, doc);
    for (const slug of slugs) run.createdIds.push(await insertPage(c, "p9a og", slug, doc));
    run.othersBefore = await othersSnapshot(run);
    if (opts.failAtEnd) throw new Error("確かめ用に、準備の最後で落とした");
  } finally {
    c.close();
  }
}

/** 後片付け。準備がどこまで進んでいても、進んだ分だけを戻す。途中の確認が失敗しても、削除と設定の復元は最後まで走らせ、そのあとで失敗を報告する */
async function cleanup(run: Run, markerSlug: string): Promise<void> {
  const restoreKey = (key: "lp" | "shop", saved: Saved | null): [string, () => Promise<void>] => [
    `設定 ${key} の復元`,
    async () => {
      if (!saved) return; // 準備が控えを取る前に落ちた。何も変えていない
      const c = await openDb();
      try {
        if (saved.had) await c.execute({ sql: "insert into settings (key, value) values (?, ?) on conflict(key) do update set value = excluded.value", args: [key, saved.value] });
        else await c.execute({ sql: "delete from settings where key = ?", args: [key] });
        expect(await readSetting(c, key), `設定 ${key} が始める前と同じに戻っている`).toEqual(saved);
      } finally {
        c.close();
      }
    },
  ];
  await runAll([
    ["作ったページの削除", () => dropCreated(run.createdIds)],
    [
      "同じ文字で始まる既存のページの確認",
      async () => {
        if (run.othersBefore === null) return; // 準備が控えを取る前に落ちた。比べる控えが無い
        const after = await othersSnapshot(run);
        expect(after, "p9a-og- で始まる既存のページが、始める前と 1 字も変わらない").toBe(run.othersBefore);
        expect(after, "目印のページが残っている").toContain(markerSlug);
      },
    ],
    ["目印のページの削除", () => (run.markerId ? dropCreated([run.markerId]) : Promise.resolve())],
    restoreKey("lp", run.saved),
    restoreKey("shop", run.savedShop),
  ]);
}

test.beforeAll(async () => {
  await prepare(R, CASES.map((k) => slugOf(k.id)), MARKER_SLUG);
});
test.afterAll(async () => {
  await cleanup(R, MARKER_SLUG);
});

const headOf = (page: Page) =>
  page.evaluate(() => {
    const m = (sel: string) => document.head.querySelector(sel)?.getAttribute("content") ?? null;
    return { ogImage: m('meta[property="og:image"]'), twitterImage: m('meta[name="twitter:image"]'), twitterCard: m('meta[name="twitter:card"]'), ogImageAlt: m('meta[property="og:image:alt"]') };
  });

for (const c of CASES) {
  test(`#${c.id} ${c.label}`, async ({ page }) => {
    await setLp(c.name, c.catchphrase ?? "");
    const SLUG = slugOf(c.id);
    await page.goto(`/${SLUG}`);
    const h = await headOf(page);
    if (c.expect === "no-image") {
      expect(h.ogImage, "og:image を出さない").toBeNull();
      expect(h.twitterImage).toBeNull();
      expect(h.ogImageAlt).toBeNull();
      expect(h.twitterCard).toBe("summary");
      expect((await page.request.get(`/site-assets/og/${SLUG}`, { maxRedirects: 0 })).status(), "画像の URL は 404").toBe(404);
      const html = (await page.content()).split("\n").filter((l) => /og:image|twitter:card/.test(l));
      if (SHOTS) {
        mkdirSync(SHOTS, { recursive: true });
        writeFileSync(join(SHOTS, `og-${c.id}.txt`), `店名: ${c.name}\n画像の URL(/site-assets/og/${SLUG})→ 404\n<head> の該当の行:\n${(await page.evaluate(() => [...document.head.querySelectorAll('meta[property^="og:image"],meta[name^="twitter:"]')].map((e) => e.outerHTML).join("\n")))}\n(page.content の該当: ${html.length} 行)\n`);
      }
      return;
    }
    expect(h.twitterCard).toBe("summary_large_image");
    expect(h.ogImage).toMatch(new RegExp(`/site-assets/og/${SLUG}\\?v=[0-9a-z]+$`));
    const res = await page.request.get(h.ogImage!);
    expect(res.status()).toBe(200);
    expect(res.headers()["content-type"]).toBe("image/png");
    const png = await res.body();
    if (SHOTS) {
      mkdirSync(SHOTS, { recursive: true });
      writeFileSync(join(SHOTS, `og-${c.id}.png`), png);
    }
    const text = ogText(c.name, c.catchphrase ?? "")!;
    if (c.expect === "name-only") expect(text.catchphrase).toBe("");
    const lay = layoutOg(text, font.widthOf);
    const img = decodePng(png);
    expect([img.w, img.h]).toEqual([OG_WIDTH, OG_HEIGHT]);
    const bands = inkBands(img);
    const lines = [...lay.nameLines.map((l) => ({ l, size: lay.nameSize })), ...lay.catchLines.map((l) => ({ l, size: lay.catchSize }))];
    const info = bands.map((b) => `y${b.top}-${b.bottom} x${b.left}-${b.right}`).join(" | ");
    expect(bands.length, `インクの帯の数が行数と同じ(帯: ${info})`).toBe(lines.length);
    bands.forEach((b, i) => {
      const { l, size } = lines[i];
      // 左は文字の始まり(余白 80px + 帯 24px = 104px 付近)。右は書体の幅から求めた行の長さ(字が消えていれば短くなる)。画像の右の余白(80px)に入らない
      expect(b.left, `行${i + 1} 左`).toBeGreaterThanOrEqual(96);
      expect(b.left, `行${i + 1} 左`).toBeLessThanOrEqual(104 + size * 0.5);
      expect(b.right, `行${i + 1} 右が余白に入らない`).toBeLessThanOrEqual(OG_WIDTH - 80);
      const want = 104 + lineWidth(l, size);
      const last = Array.from(l).at(-1)!;
      const tol = 10 + (SPARSE_END.has(last) ? size * 0.6 : size * 0.12);
      expect(Math.abs(b.right - want), `行${i + 1}「${l.slice(-6)}」の右端 ${b.right} が、書体の幅から求めた ${Math.round(want)} と合う(字が消えていない)`).toBeLessThanOrEqual(tol);
    });
    // 上下の端に出ない。行どうし(店名とキャッチコピーも)は、帯が分かれている(重ならない)
    expect(bands[0].top).toBeGreaterThanOrEqual(30);
    expect(bands.at(-1)!.bottom).toBeLessThanOrEqual(OG_HEIGHT - 30);
    for (let i = 1; i < bands.length; i++) expect(bands[i].top).toBeGreaterThan(bands[i - 1].bottom);
    // 「…」: 上限を超えたときだけ末尾に付く
    const over = c.name.length > 60 && Array.from(c.name).length > 60;
    expect(text.name.endsWith("…")).toBe(over);
    if (c.id === "14") expect(text.catchphrase.endsWith("…")).toBe(true);
    if (c.id === "12" || c.id === "13") expect(text.catchphrase.endsWith("…")).toBe(false);
    if (c.id === "11") expect(lay.nameSize, "いま正しく出ている名前の大きさは変わらない").toBe(56);
    if (c.id === "04" || c.id === "13") expect(Array.from(text.name)).toHaveLength(60);
    if (c.id === "13") expect(lay.nameSize, "下限(店名 40px)まで").toBeGreaterThanOrEqual(40);
  });
}

// 後片付けの確かめ(修正 4)。準備が途中で落ちても、後片付けを通ると、ページ(下書き・公開版・日時・版の履歴)・素材・設定の全部が、始める前と同じ
test.describe("準備が失敗したあとの後片付け", () => {
  const nest = () => {
    const tag = Math.random().toString(36).slice(2, 8);
    return { slugs: [`p9a-og-nest-${tag}-1`, `p9a-og-nest-${tag}-2`], marker: `p9a-og-nest-${tag}-existing` };
  };
  test("同じ URL 名の既存のページがあると、準備は何も作らずに失敗し、後片付けのあとも全部同じ", async () => {
    const n = nest();
    const existingId = await plantExisting(n.slugs[1]); // 公開済み・版の履歴・素材つきの既存のページ
    const before = await dumpDb();
    const run = newRun();
    try {
      await expect(prepare(run, n.slugs, n.marker)).rejects.toThrow(/すでにある/);
      expect(run.markerId, "目印も作っていない").toBe(0);
      expect(run.createdIds).toEqual([]);
      await cleanup(run, n.marker); // 控えが取れていない状態でも、確認で失敗せず最後まで走る
      expect(await dumpDb(), "ページ・版の履歴・素材・設定の全部が、始める前と同じ").toBe(before);
    } finally {
      await dropCreated([existingId]);
    }
  });
  test("準備が作ったあとの最後で落ちても、後片付けのあと全部同じ", async () => {
    const n = nest();
    const before = await dumpDb();
    const run = newRun();
    await expect(prepare(run, n.slugs, n.marker, { failAtEnd: true })).rejects.toThrow(/確かめ用/);
    expect(await dumpDb(), "準備は実際に途中まで進んでいる").not.toBe(before);
    await cleanup(run, n.marker);
    expect(await dumpDb(), "ページ・版の履歴・素材・設定の全部が、始める前と同じ").toBe(before);
  });
  test("後片付けの途中の確認が失敗しても、削除と設定の復元は最後まで走り、そのあとで失敗を報告する", async () => {
    const n = nest();
    const before = await dumpDb();
    const run = newRun();
    await prepare(run, n.slugs, n.marker);
    expect(await dumpDb()).not.toBe(before);
    run.othersBefore = "[]"; // 「既存のページの確認」を、わざと失敗させる
    await expect(cleanup(run, n.marker)).rejects.toThrow(/既存のページの確認/);
    expect(await dumpDb(), "確認が失敗しても、全部戻っている(作ったページ・目印の削除と設定の復元は走った)").toBe(before);
  });
});

// 最後に置く。ここまでのテストで、同じ文字(p9a-og-)で始まる既存のページ(目印)が、1 字も変わらず残っている
test("同じ文字で始まる既存のページは、テストの前後で変わらない", async () => {
  expect(R.markerId, "目印のページを置いた").toBeGreaterThan(0);
  const now = await othersSnapshot(R);
  expect(now, "p9a-og- で始まる既存のページが、始める前と 1 字も変わらない").toBe(R.othersBefore);
  expect(now).toContain(MARKER_SLUG);
  // 作ったページの URL 名は、実行ごとの印が入っていて、目印と重ならない
  expect(CASES.map((k) => slugOf(k.id))).not.toContain(MARKER_SLUG);
});
