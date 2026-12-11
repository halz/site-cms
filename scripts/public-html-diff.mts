// 公開ページの HTML の差を確かめる(P9b 6 章の証明)。
//   npx tsx scripts/public-html-diff.mts <比べる元のフォルダー(main をビルドしたもの)> [出力フォルダー]
// 先に、この作業フォルダーと元のフォルダーの両方で npm run build しておく。
// やること: 使い捨ての DB に、12 のテンプレート・6 つのページの型・写真の入ったページ(セクションの種類 × デザイン案)を入れ、同じ DB の写しを 2 つの next start(この作業フォルダーと元)で配り、
// すべての公開ページの HTML を取って比べる。
//   1. 写真の説明(<img> の alt の値)を伏せたうえで、差が 0 であること(自動で振られる ID・ビルドごとに変わるファイル名は、同じ形にそろえてから比べる)
//   2. alt が変わった場所の一覧が、チェック(seoCheck)が数える「中身の写真」の一覧と一致すること(メインビジュアル・背景などは変わらない)
// 環境変数 HTML_DIFF_STRICT=1 にすると、元(直前の先端をビルドしたもの)と「写真の説明も含めて」1 文字も違わないこと(伏せずに比べる・変わった alt が 0)を確かめる(P9c: 公開ページが変わらない証明)。
// 使い捨ての DB と一時フォルダーは、終わりに消す。外へは通信しない。本番・試用サイトには触らない。お店のデータはすべて架空
import { type ChildProcess, spawn, spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { createClient } from "@libsql/client";

const mainDir = resolve(process.argv[2] ?? "");
const outDir = resolve(process.argv[3] ?? "public-html-diff-out");
if (!process.argv[2]) {
  console.error("使い方: npx tsx scripts/public-html-diff.mts <main をビルドしたフォルダー> [出力フォルダー]");
  process.exit(2);
}
const root = process.cwd();
const tmp = mkdtempSync(join(tmpdir(), "lp-html-diff-"));
const dbA = join(tmp, "branch.db");
const dbB = join(tmp, "main.db");
const secret = () => randomBytes(24).toString("base64url");
const baseEnv: NodeJS.ProcessEnv = {
  ...process.env,
  TURSO_AUTH_TOKEN: "",
  ADMIN_PASSWORD: secret(),
  GOD_PASSWORD: secret(),
  SESSION_SECRET: secret(),
  CRON_SECRET: secret(),
  ANTHROPIC_API_KEY: "",
  NEXT_TELEMETRY_DISABLED: "1",
  VERCEL_ENV: "",
};
const PORT_A = Number(process.env.HTML_DIFF_PORT_A ?? 3161);
const PORT_B = Number(process.env.HTML_DIFF_PORT_B ?? 3162);

const servers: ChildProcess[] = [];
const cleanup = () => {
  for (const s of servers) s.kill("SIGTERM");
  servers.length = 0;
  rmSync(tmp, { recursive: true, force: true });
};
for (const sig of ["SIGINT", "SIGTERM"] as const)
  process.on(sig, () => {
    cleanup();
    process.exit(130);
  });

const PIXEL = "/site-assets/00000000000000000000000000000001";

async function seed() {
  process.env.TURSO_DATABASE_URL = `file:${dbA}`;
  const mig = spawnSync("npx", ["tsx", "src/db/migrate.mts"], { cwd: root, env: { ...baseEnv, TURSO_DATABASE_URL: `file:${dbA}` }, stdio: "inherit" });
  if (mig.status !== 0) throw new Error("マイグレーションに失敗");
  const { normalizeLpDoc } = await import("@/lp/core/doc");
  const { LP_SECTION_TYPES, LP_SECTIONS, newSection } = await import("@/lp/core/doc");
  const { buildPageKindDoc, buildTemplateDoc, LP_PAGE_KINDS, LP_TEMPLATES } = await import("@/lp/templates");
  const docs: { slug: string; doc: ReturnType<typeof normalizeLpDoc> }[] = [];

  /** 写真の欄(image / photo / imageBefore)を、空なら埋める。own = 写真の説明の欄(〜Alt)も埋める */
  const fill = (v: unknown, own: boolean): unknown => {
    if (Array.isArray(v)) return v.map((x) => fill(x, own));
    if (v && typeof v === "object") {
      const o = { ...(v as Record<string, unknown>) };
      for (const k of Object.keys(o)) o[k] = fill(o[k], own);
      for (const k of ["image", "photo", "imageBefore"] as const) {
        if (k in o && !o[k]) {
          o[k] = PIXEL;
          if (own) o[`${k}Alt`] = `OWN-${k}`;
        }
      }
      if ("src" in o && "caption" in o && "alt" in o) {
        o.src = o.src || PIXEL;
        if (own) o.alt = "OWN-alt";
      }
      return o;
    }
    return v;
  };
  const withPhotos = (doc: ReturnType<typeof normalizeLpDoc>, own: boolean) => normalizeLpDoc({ ...doc, sections: doc.sections.map((s) => ({ ...s, props: fill(s.props, own) })) });

  for (const t of LP_TEMPLATES) {
    const d = buildTemplateDoc(t);
    docs.push({ slug: `tpl-${t.id}`, doc: d });
    docs.push({ slug: `tpl-${t.id}-ph`, doc: withPhotos(d, false) });
  }
  for (const k of LP_PAGE_KINDS) docs.push({ slug: `kind-${k.id}`, doc: buildPageKindDoc(k, null) });
  // 写真の入ったページ: セクションの種類 × デザイン案ごとに 1 ページ(説明なし・自分の説明あり)
  for (const type of LP_SECTION_TYPES) {
    for (const v of LP_SECTIONS[type].variants) {
      const s = newSection(type, "s1");
      s.variant = v.id;
      const base = normalizeLpDoc({ meta: { title: "", description: "" }, sections: [s] });
      const filled = withPhotos(base, false);
      if (JSON.stringify(filled.sections) === JSON.stringify(base.sections)) continue; // 写真の欄が無い種類は、ここでは足さない(テンプレートで確かめている)
      docs.push({ slug: `ph-${type}-${v.id}`, doc: filled });
      docs.push({ slug: `ph-${type}-${v.id}-own`, doc: withPhotos(base, true) });
    }
  }
  // 写真の一覧が空から始まる「ギャラリー」: デザイン案ごとに、3 枚(キャプションあり・1 枚は自分の説明つき)と 1 枚だけ(見出しが説明になる)
  for (const v of LP_SECTIONS.gallery.variants) {
    const mk = (images: { src: string; caption: string; alt: string }[]) => {
      const g = newSection("gallery", "g1");
      g.variant = v.id;
      g.props = { ...g.props, heading: "ギャラリーの見出し", images };
      return normalizeLpDoc({ meta: { title: "", description: "" }, sections: [g] });
    };
    docs.push({ slug: `ph-gallery-${v.id}-3`, doc: mk([{ src: PIXEL, caption: "カット", alt: "" }, { src: PIXEL, caption: "", alt: "" }, { src: PIXEL, caption: "カラー", alt: "OWN-gallery" }]) });
    docs.push({ slug: `ph-gallery-${v.id}-1`, doc: mk([{ src: PIXEL, caption: "", alt: "" }]) });
  }
  const c = createClient({ url: `file:${dbA}` });
  await c.execute("PRAGMA journal_mode = DELETE");
  const now = new Date().toISOString();
  await c.execute({ sql: "insert or replace into settings (key, value) values ('shop', ?)", args: [JSON.stringify({ shopName: "テスト美容室", shopPhone: "03-1234-5678", shopAddress: "東京都千代田区1-1" })] });
  await c.execute({ sql: "insert or replace into settings (key, value) values ('lp', ?)", args: [JSON.stringify({ enabled: true, indexable: true })] });
  for (const d of docs) {
    await c.execute({ sql: "insert into lp_pages (title, slug, is_home, draft, published, published_at, updated_at) values (?, ?, 0, ?, ?, ?, ?)", args: [`テスト ${d.slug}`, d.slug, JSON.stringify(d.doc), JSON.stringify(d.doc), now, now] });
  }
  c.close();
  copyFileSync(dbA, dbB);
  writeFileSync(join(tmp, "docs.json"), JSON.stringify(docs));
  return docs;
}

const start = (dir: string, port: number, db: string) => {
  const p = spawn(process.execPath, [join(dir, "node_modules", "next", "dist", "bin", "next"), "start", "-p", String(port), "-H", "localhost"], { cwd: dir, env: { ...baseEnv, TURSO_DATABASE_URL: `file:${db}` }, stdio: ["ignore", "ignore", "inherit"] });
  servers.push(p);
  return p;
};
async function ready(port: number) {
  for (let i = 0; i < 120; i++) {
    try {
      if ((await fetch(`http://localhost:${port}/admin/login`)).ok) return;
    } catch {
      /* 起動待ち */
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`サーバー(${port})が起動しませんでした`);
}

/**
 * React が HTML の終わりへ埋め込む「中身の写し」(self.__next_f.push)は、行の番号(16:・1a: など)と、どこで行を分けるかが、送る順や同じ部品の使い回しで変わることがある(中身は同じ)。
 * 他の行から参照されている行($16・$L16 など)は、参照の場所へ展開して(行の番号を外し)、どこにも参照されない行だけを並べ替えて比べる。どちらのサーバーにも同じ処理をかける
 */
const flight = (html: string) => {
  const lines: string[] = [];
  const rest = html.replace(/<script>self\.__next_f\.push\((\[[\s\S]*?\])\)<\/script>/g, (_m, arr: string) => {
    try {
      const v = JSON.parse(arr) as unknown[];
      if (typeof v[1] === "string") lines.push(...v[1].split("\n"));
    } catch {
      lines.push(`?:${arr}`);
    }
    return "";
  });
  const rows = new Map<string, string>();
  for (const l of lines.join("\n").split("\n")) {
    const m = /^([0-9a-f]+):([\s\S]*)$/.exec(l);
    if (m) rows.set(m[1], m[2]);
    else if (l) rows.set(`#${rows.size}`, l);
  }
  const used = new Set<string>();
  const inline = (text: string, depth: number): string =>
    depth > 40
      ? text
      : text.replace(/"\$L?([0-9a-f]+)"/g, (whole, id: string) => {
          const r = rows.get(id);
          if (r === undefined) return whole;
          used.add(id);
          return inline(r, depth + 1);
        });
  const top = [...rows.entries()].map(([id, text]) => [id, inline(text, 0)] as const);
  const roots = top.filter(([id]) => !used.has(id)).map(([, t]) => t);
  return `${rest}\n<flight>\n${roots.sort().join("\n")}`;
};
/** ビルドごと・実行ごとに変わる部分を、同じ形にそろえる */
const same = (html: string) =>
  flight(html)
    .replace(/localhost:\d+/g, "localhost:PORT")
    .replace(/_R_[A-Za-z0-9]+_/g, "_R_")
    .replace(/\/_next\/static\/[^"'\s)\\]+/g, "/_next/static/X")
    .replace(/(\\*"b\\*":\\*")[^"\\]*(\\*")/g, "$1X$2")
    .replace(/\?dpl=[^"'\s)\\]+/g, "");
const IMG = /<img\b[^>]*>/g;
const altOf = (tag: string) => /\balt="([^"]*)"/.exec(tag)?.[1] ?? null;
// 写真の説明の値だけを伏せる。HTML の <img alt="…"> と、同じ内容を React が埋め込む JSON(\"alt\":\"…\")の両方
const maskAlt = (html: string) => html.replace(IMG, (t) => t.replace(/\balt="[^"]*"/, 'alt=""')).replace(/(\\"alt\\":\\")(?:(?!\\").)*(\\")/g, "$1$2").replace(/("alt":")[^"]*(")/g, "$1$2");
const STRICT = process.env.HTML_DIFF_STRICT === "1";
const decode = (s: string) => s.replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&#x27;|&#39;/g, "'");

try {
  const docs = await seed();
  const { pagePhotos } = await import("@/lp/core/seo-check");
  start(root, PORT_A, dbA);
  start(mainDir, PORT_B, dbB);
  await Promise.all([ready(PORT_A), ready(PORT_B)]);
  mkdirSync(outDir, { recursive: true });
  const today = new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);

  type Row = { slug: string; status: [number, number]; maskedDiff: boolean; changed: string[]; expected: string[]; changedOk: boolean };
  const rows: Row[] = [];
  let bad = 0;
  for (const d of docs) {
    const [a, b] = await Promise.all(
      [PORT_A, PORT_B].map(async (port) => {
        const r = await fetch(`http://localhost:${port}/${d.slug}`);
        return { status: r.status, html: same(await r.text()) };
      }),
    );
    const maskedA = maskAlt(a.html);
    const maskedB = maskAlt(b.html);
    const imgsA = a.html.match(IMG) ?? [];
    const imgsB = b.html.match(IMG) ?? [];
    // alt が変わった場所(同じ並びの <img> どうしで、alt が違うもの)
    const changed: string[] = [];
    if (imgsA.length === imgsB.length) imgsA.forEach((t, i) => (altOf(t) !== altOf(imgsB[i]) ? changed.push(decode(altOf(t) ?? "")) : null));
    // チェックが数える「中身の写真」のうち、説明(自分の・近くの文字・見出し)が出るもの
    const expected = pagePhotos(d.doc, today)
      .flatMap((x) => x.spots)
      .map((s) => s.alt)
      .filter(Boolean);
    const maskedDiff = STRICT ? a.html !== b.html : maskedA !== maskedB;
    const sortedEq = STRICT ? changed.length === 0 : JSON.stringify([...changed].sort()) === JSON.stringify([...expected].sort());
    const ok = !maskedDiff && imgsA.length === imgsB.length && sortedEq && a.status === 200 && b.status === 200;
    if (!ok) bad++;
    if (maskedDiff) {
      writeFileSync(join(outDir, `${d.slug}.branch.html`), STRICT ? a.html : maskedA);
      writeFileSync(join(outDir, `${d.slug}.main.html`), STRICT ? b.html : maskedB);
    }
    // 元の main の alt は、すべて空のまま(伏せる前の比べで、main 側に説明が無いこと)
    const mainHasAlt = !STRICT && imgsB.some((t) => (altOf(t) ?? "") !== "");
    rows.push({ slug: d.slug, status: [a.status, b.status], maskedDiff, changed, expected, changedOk: sortedEq && !mainHasAlt });
    if (mainHasAlt) bad++;
  }
  writeFileSync(join(outDir, "result.json"), JSON.stringify(rows, null, 1));
  const tsv = ["ページ\t状態(作業/元)\talt を伏せた差\t<img> の数(作業/元)ではなく、変わった alt の数\t期待(チェックの数える写真)の数\t一致"];
  for (const r of rows) tsv.push(`${r.slug}\t${r.status.join("/")}\t${r.maskedDiff ? "差あり" : "0"}\t${r.changed.length}\t${r.expected.length}\t${r.changedOk && !r.maskedDiff ? "○" : "×"}`);
  writeFileSync(join(outDir, "result.tsv"), tsv.join("\n") + "\n");
  const changedAlts = rows.reduce((n, r) => n + r.changed.length, 0);
  console.log(`${STRICT ? "【厳密: alt を伏せない】" : ""}ページ ${rows.length} 件 / ${STRICT ? "差 0" : "alt を伏せた差 0"}: ${rows.filter((r) => !r.maskedDiff).length} 件 / 変わった alt: ${changedAlts} か所 / 不一致: ${bad} 件`);
  process.exitCode = bad === 0 ? 0 : 1;
} catch (e) {
  console.error(e);
  process.exitCode = 1;
} finally {
  cleanup();
}
