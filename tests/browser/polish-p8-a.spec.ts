// P8 の前の修正(design/polish-spec-before-p8.md)の、公開と同じ描き方(プレビュー)で測れる項目を、本物の Chromium で確かめる。どれも、直す前のコードでは失敗する確認。
//  F1 stats の数字は 14px 未満にしない・はみ出さない(W/M・絵文字・全角の最悪の入力、幅 320・390・1100、5 スタイル)
//  F2 日本語だけの英字ラベルは斜めにしない(英字だけは斜体のまま)  F4 年表(縦)の PC  F5 年表(文章)の本文  F6 札の行のラベル・表の見出し
//  F7 写真なしの帯  F8 白・灰のお店の選んだ札の縁  F9 「表示を減らす」  F10 札の列の名前・輪  F14 clients の「その他」  F15 スマホの札の列
import { LP_STYLE_IDS } from "@/lp/core/style";
import { PAGE_ID, PAGE_SLUG } from "./docs";
import { expect, openDb, openEditor, resetPage, savedProps, test, waitSaved } from "./fixtures";
import { FREEZE, THEME } from "./industry-docs";
import { timelineSec, tlItem, workItem, worksSec } from "./industry-b-docs";
import { BROWSER_COLOR, ratio } from "./polish-util";
import { install, preview, sec } from "./rhythm-docs";

const WHITE = { kind: "brand", hex: "#ffffff" } as const;
const GRAY = { kind: "brand", hex: "#808080" } as const;
const NAVY = { kind: "brand", hex: "#1f3a68" } as const;

// ---- F1 ----
const stats = (id: string, n: number, value: string, unit: string) =>
  sec("stats", id, "row", { items: Array.from({ length: n }, (_, i) => ({ value, unit, label: `ラベル ${i + 1}`, caption: "" })) });
const WORST = [
  ["WWWWWW + 単位 2 字", "WWWWWW", "ヶ月"],
  ["MMMMMM + 単位 2 字", "MMMMMM", "万円"],
  ["絵文字 6 + 単位 2 字", "😀😀😀😀😀😀", "万円"],
  ["全角 6 + 単位 2 字", "◯◯◯◯◯◯", "万円"],
  // 14px でも数字だけで列を超える入力(デザイナーが 320 で 9.53px と測った): 14px のまま、数字が枠の中で折り返し、単位は下の中央
  ["⬳ 6 + 単位 2 字", "⬳⬳⬳⬳⬳⬳", "万円"],
] as const;

for (const style of LP_STYLE_IDS) {
  for (const width of [320, 390, 768, 1100]) {
    test(`F1. ${style}・幅 ${width}: 最悪の入力でも、数字は 14px 未満にならず、項目の中・ページからはみ出さない`, async ({ page }) => {
      await resetPage("styleAll");
      const secs = WORST.flatMap(([, v, u], k) => [stats(`s${k}a`, 2, v, u), stats(`s${k}b`, 5, v, u)]);
      await install("styleAll", [sec("hero", "h", "center"), ...secs], THEME(style));
      await preview(page, "styleAll", width);
      await page.evaluate(() => document.fonts.ready);
      const rows = await page.evaluate(() =>
        [...document.querySelectorAll<HTMLElement>("[data-lp-root] [data-lp-k~='sec']")]
          .filter((s) => s.querySelector(".lp-stat"))
          .map((s) => {
            let px = Infinity;
            let over = -Infinity;
            let unitBad = 0;
            for (const li of s.querySelectorAll<HTMLElement>("li")) {
              const p = li.querySelector<HTMLElement>(".lp-stat")!;
              px = Math.min(px, parseFloat(getComputedStyle(p).fontSize));
              const lr = li.getBoundingClientRect();
              const contentRight = lr.right - parseFloat(getComputedStyle(li).paddingRight);
              for (const c of p.children) {
                const r = c.getBoundingClientRect();
                over = Math.max(over, r.right - contentRight, lr.left - r.left);
              }
              // 単位は「数字と同じ行(右)」か「数字の下・中央(中心の差 2px 以内)」。斜め・離れた位置は不可
              const v = p.children[0].getBoundingClientRect();
              const u = p.children[1]?.getBoundingClientRect();
              if (u) {
                const right = Math.min(u.bottom, v.bottom) - Math.max(u.top, v.top) >= Math.min(u.height, v.height) / 2 && u.left >= v.right - 0.5;
                const below = u.top >= v.bottom - 0.5 && Math.abs((u.left + u.right) / 2 - (v.left + v.right) / 2) <= 2;
                if (!right && !below) unitBad++;
              }
              over = Math.max(over, p.scrollWidth - p.clientWidth);
            }
            return { n: s.querySelectorAll("li").length, text: s.querySelector(".lp-stat")!.textContent, px, over, unitBad };
          }),
      );
      expect(rows).toHaveLength(WORST.length * 2);
      for (const r of rows) {
        expect(r.px, `${r.n} 個・${r.text}: 数字の大きさ`).toBeGreaterThanOrEqual(14 - 0.01);
        expect(r.over, `${r.n} 個・${r.text}: 項目からのはみ出し`).toBeLessThanOrEqual(0.5);
        expect(r.unitBad, `${r.n} 個・${r.text}: 単位は数字の右(同じ行)か下の中央`).toBe(0);
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    });
  }
}

// ---- F2 ----
// 日本語を含むラベルは、どの書体でも傾けない(0 度)。英字だけのラベル(NEWS)は、これまでどおり斜体のまま(明朝・ゴシックなど斜体を持たない書体でも傾ける)
for (const style of ["natural", "classic"] as const) {
  for (const font of ["style", "sans", "serif"] as const) {
    for (const width of [1100, 390]) {
      test(`F2. ${style}・書体 ${font}・幅 ${width}: 日本語を含む英字ラベルは傾けない(font-style: normal と同じ絵)。英字だけの NEWS は斜体のまま`, async ({ page }) => {
        await resetPage("styleAll");
        const labels = ["お知らせ", "ご案内", "NEWS", "ご案内 Guide", "其の一"];
        await install("styleAll", labels.map((e, i) => sec("campaign", `e${i}`, "card", { eyebrow: e, title: `見出し ${i}`, body: "本文です。" })), { ...THEME(style), font });
        await preview(page, "styleAll", width);
        await page.addStyleTag({ content: FREEZE });
        await page.evaluate(() => document.fonts.ready);
        const shots = async () => {
          const out: Buffer[] = [];
          for (let i = 0; i < labels.length; i++) out.push(await page.locator(".lp-eyebrow").nth(i).screenshot());
          return out;
        };
        const natural = await shots();
        // 傾きを無くした絵(font-style: normal)と比べる
        await page.addStyleTag({ content: ".lp-eyebrow{font-style:normal !important}" });
        const upright = await shots();
        for (const i of [0, 1, 4]) expect(natural[i].equals(upright[i]), `「${labels[i]}」は傾いていない`).toBe(true);
        expect(natural[2].equals(upright[2]), "英字だけの NEWS は斜体のまま").toBe(false);
        // 「ご案内 Guide」の日本語の部分は、傾いていない(英字の部分は書体次第)
        const synth = await page.evaluate(() => [...document.querySelectorAll(".lp-eyebrow")].map((e) => getComputedStyle(e).fontSynthesisStyle));
        expect(synth, "日本語を含むラベルだけ、偽の斜体を作らない").toEqual(["none", "none", "auto", "none", "none"]);
      });
    }
  }
}

// ---- F2(見出しの型: concept・reasons・faq の 3 種類。公開ページ・プレビュー・編集画面) ----
// 英字ラベルの描き方の経路が複数あり(plainText・編集欄・Headline の公開側・SectionHead・campaign)、公開側の Headline だけ日本語の判定を通っていなかった(PR #23 の再レビュー)。
// 3 種類の見出しの型 × ラベル 3 通り(日本語だけ・日本語+英字・英字だけ)を、公開・プレビューで同じ表にする。傾き(font-style)の絵は、傾きを無くした絵と比べる
const HL_TYPES = ["concept", "reasons", "faq"] as const;
const HL_LABELS = ["お知らせ", "ご案内 Guide", "NEWS"] as const;
const HL_JA = [true, true, false] as const;
const hlSections = (labels: readonly string[]) => HL_TYPES.flatMap((t) => labels.map((e, i) => sec(t, `${t}${i}`, null, { eyebrow: e, heading: `見出し ${t} ${i}` })));
type EyebrowRow = { text: string; ja: boolean; synth: string; fs: string };
const readEyebrows = (page: import("@playwright/test").Page) =>
  page.evaluate(() => [...document.querySelectorAll<HTMLElement>("[data-lp-root] .lp-eyebrow")].map((e) => ({ text: e.textContent ?? "", ja: e.classList.contains("lp-ja"), synth: getComputedStyle(e).fontSynthesisStyle, fs: getComputedStyle(e).fontStyle }))) as Promise<EyebrowRow[]>;
/** 全部の英字ラベルを、日本語を含むものだけ lp-ja・偽の斜体なしにそろえて確かめ、傾きを無くした絵と比べる(日本語は同じ・NEWS は違う) */
async function checkHeadlineEyebrows(page: import("@playwright/test").Page, where: string) {
  await page.addStyleTag({ content: FREEZE });
  await page.evaluate(() => document.fonts.ready);
  const rows = await readEyebrows(page);
  expect(rows.map((r) => r.text), `${where}: 英字ラベルは 3 種類 × 3 通り`).toEqual(HL_TYPES.flatMap(() => [...HL_LABELS]));
  rows.forEach((r, i) => {
    const ja = HL_JA[i % 3];
    expect(r.ja, `${where}: 「${r.text}」の lp-ja`).toBe(ja);
    expect(r.synth, `${where}: 「${r.text}」の偽の斜体`).toBe(ja ? "none" : "auto");
  });
  const shots = async () => {
    const out: Buffer[] = [];
    for (let i = 0; i < rows.length; i++) out.push(await page.locator("[data-lp-root] .lp-eyebrow").nth(i).screenshot());
    return out;
  };
  const natural = await shots();
  const tag = await page.addStyleTag({ content: "[data-lp-root] .lp-eyebrow{font-style:normal !important}" });
  const upright = await shots();
  await tag.evaluate((e) => (e as Element).remove());
  // 日本語だけは傾きを無くした絵と同じ・英字だけは違う。「ご案内 Guide」の英字の部分は書体が本物の斜体を持てば傾く(偽の斜体を作らないことだけ、上で確かめた)
  rows.forEach((r, i) => {
    if (i % 3 === 1) return;
    expect(natural[i].equals(upright[i]), `${where}: 「${r.text}」(${HL_TYPES[Math.floor(i / 3)]})は${i % 3 === 0 ? "傾いていない" : "斜体のまま"}`).toBe(i % 3 === 0);
  });
}
let hlSlug = 0;
for (const style of ["natural", "classic"] as const) {
  for (const font of ["style", "sans", "serif"] as const) {
    for (const width of [1100, 390]) {
      test(`F2. 見出しの型(concept・reasons・faq)・${style}・書体 ${font}・幅 ${width}: プレビューと公開ページで、日本語を含む英字ラベルは傾かない(NEWS は斜体のまま)`, async ({ page }) => {
        await resetPage("styleAll");
        await install("styleAll", hlSections(HL_LABELS), { ...THEME(style), font });
        await preview(page, "styleAll", width);
        await checkHeadlineEyebrows(page, "プレビュー");
        // 公開ページ(60 秒キャッシュに当たらない URL 名で取る。最初の公開が作る共通のヘッダー・ナビの設定は、終わったら元に戻す)
        const slug = `f2-hl-${style}-${font}-${width}-${hlSlug++}`;
        const c = await openDb();
        const siteBefore = (await c.execute("select value from settings where key = 'lp-site'")).rows[0]?.value ?? null;
        const pubBefore = (await c.execute({ sql: "select published, published_at from lp_pages where id = ?", args: [PAGE_ID.styleAll] })).rows[0];
        try {
          await c.execute({ sql: "update lp_pages set published = draft, published_at = ?, slug = ? where id = ?", args: [new Date().toISOString(), slug, PAGE_ID.styleAll] });
          await page.goto(`/${slug}`);
          await expect(page.locator("[data-lp-root]")).toBeVisible();
          await checkHeadlineEyebrows(page, "公開ページ");
        } finally {
          if (siteBefore === null) await c.execute("delete from settings where key = 'lp-site'");
          else await c.execute({ sql: "update settings set value = ? where key = 'lp-site'", args: [String(siteBefore)] });
          // 公開の状態も戻す(残すと、あとの site.spec の「公開中のページ数」が 1 つ増える)
          await c.execute({ sql: "update lp_pages set slug = ?, published = ?, published_at = ? where id = ?", args: [PAGE_SLUG.styleAll, pubBefore.published as string | null, pubBefore.published_at as string | null, PAGE_ID.styleAll] });
          c.close();
        }
      });
    }
  }
}

test("F2. 見出しの型(concept・reasons・faq)の編集画面: 保存済みのラベルも、打った直後も、保存して開き直したあとも、日本語を含むものだけ傾かない", async ({ page }) => {
  await resetPage("styleAll");
  await page.setViewportSize({ width: 1100, height: 900 });
  const eyebrowField = (id: string) => page.locator(`[data-section-id="${id}"] .lp-eyebrow[contenteditable]`);
  // 1) 保存済みのラベルで開く
  await install("styleAll", hlSections(HL_LABELS), THEME("natural"));
  await openEditor(page, "styleAll");
  const opened = await readEyebrows(page);
  expect(opened.map((r) => r.text)).toEqual(HL_TYPES.flatMap(() => [...HL_LABELS]));
  opened.forEach((r, i) => {
    expect(r.ja, `開いた直後: 「${r.text}」の lp-ja`).toBe(HL_JA[i % 3]);
    expect(r.synth, `開いた直後: 「${r.text}」の偽の斜体`).toBe(HL_JA[i % 3] ? "none" : "auto");
  });
  // 2) ラベルが空の欄に打つ(種類ごとに別の文字): 打った直後に切り替わる → 保存 → 開き直しても同じ
  await resetPage("styleAll");
  await install("styleAll", [...HL_TYPES.map((t) => sec(t, `${t}0`, null, { eyebrow: "", heading: `見出し ${t}` }))], THEME("natural"));
  await openEditor(page, "styleAll");
  for (const t of HL_TYPES) {
    const f = eyebrowField(`${t}0`);
    await f.scrollIntoViewIfNeeded();
    await expect(f, `${t}: 打つ前(空)は lp-ja なし`).not.toHaveClass(/lp-ja/);
  }
  for (const [i, t] of HL_TYPES.entries()) {
    const f = eyebrowField(`${t}0`);
    await f.click();
    await page.keyboard.type(HL_LABELS[i]);
    // 打った直後(保存を待たない)
    await expect(f, `${t}: 打った直後「${HL_LABELS[i]}」`).toHaveClass(HL_JA[i] ? /lp-ja/ : /^(?!.*lp-ja)/);
    expect(await f.evaluate((e) => getComputedStyle(e).fontSynthesisStyle), `${t}: 打った直後の偽の斜体`).toBe(HL_JA[i] ? "none" : "auto");
  }
  // 消して英字だけに戻すと、lp-ja が外れる(「お知らせ」→「NEWS」)
  const f0 = eyebrowField("concept0");
  await f0.click();
  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.type("NEWS");
  await expect(f0).not.toHaveClass(/lp-ja/);
  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.type("お知らせ");
  await expect(f0).toHaveClass(/lp-ja/);
  await waitSaved(page);
  expect(await savedProps("styleAll", "concept0")).toMatchObject({ eyebrow: "お知らせ" });
  // 保存して開き直したあと
  await openEditor(page, "styleAll");
  const reopened = await readEyebrows(page);
  expect(reopened.map((r) => r.text)).toEqual([...HL_LABELS]);
  reopened.forEach((r, i) => {
    expect(r.ja, `開き直した後: 「${r.text}」の lp-ja`).toBe(HL_JA[i]);
    expect(r.synth, `開き直した後: 「${r.text}」の偽の斜体`).toBe(HL_JA[i] ? "none" : "auto");
  });
});

// ---- F4・F5 ----
/** ブラウザの中で使う: 式(CSS の値)の px */
const PROBE = `const px = (root, v) => { const d = document.createElement("div"); d.style.cssText = "position:absolute;visibility:hidden;font-size:" + v; root.append(d); const n = parseFloat(getComputedStyle(d).fontSize); d.remove(); return n; };`;

for (const style of LP_STYLE_IDS) {
  test(`F4. ${style}・幅 1100: 年表(縦)の年は 24px で 1 行・題名は --lp-fs-h3 の 600・本文は 15px・行間 1.8(3 件の 1 列・8 件の 2 段組)`, async ({ page }) => {
    await resetPage("styleAll");
    await install("styleAll", [sec("hero", "h", "center"), timelineSec("vertical", 3, "t3"), sec("concept", "c", "center", { heading: "間", body: "文章です。" }), timelineSec("vertical", 8, "t8")], THEME(style));
    await preview(page, "styleAll", 1100);
    await page.evaluate(() => document.fonts.ready);
    const rows = await page.evaluate(`(() => { ${PROBE}
      return [...document.querySelectorAll("section.lp-ind")].filter((s) => s.querySelector(".lp-ind-tli")).map((s) => {
        const li = s.querySelector(".lp-ind-tli");
        const yr = li.querySelector(".lp-ind-tyr"); const h = li.querySelector(".lp-ind-tc > h3"); const p = li.querySelector(".lp-ind-tc > p");
        const cs = (e) => getComputedStyle(e);
        return { n: s.querySelectorAll(".lp-ind-tli").length, year: cs(yr).fontSize, yearLines: Math.round(yr.getBoundingClientRect().height / parseFloat(cs(yr).lineHeight)), h3: parseFloat(cs(h).fontSize), h3want: px(s, "var(--lp-fs-h3, 17px)"), h3w: cs(h).fontWeight, p: cs(p).fontSize, pLh: parseFloat(cs(p).lineHeight) };
      }); })()`) as { n: number; year: string; yearLines: number; h3: number; h3want: number; h3w: string; p: string; pLh: number }[];
    expect(rows.map((r) => r.n)).toEqual([3, 8]);
    for (const r of rows) {
      expect(r.year, `${r.n} 件: 年`).toBe("24px");
      expect(r.yearLines, `${r.n} 件: 年は 1 行`).toBe(1);
      expect(r.h3).toBeCloseTo(r.h3want, 1);
      expect(r.h3w).toBe("600");
      expect(r.p).toBe("15px");
      expect(r.pLh).toBeCloseTo(27, 1);
    }
  });

  test(`DIAG ${style}: 年の列の幅と字の幅(一時の測定。測ったら消す)`, async ({ page }) => {
    await resetPage("styleAll");
    const years = ["2024", "◯◯◯◯", "令和6年", "令和六年", "昭和初期", "平成元年", "〇〇〇〇", "●●●●", "□□□□", "◯", "〇", "年年年年"];
    const items = years.map((y, i) => ({ ...tlItem(i), year: y }));
    await install("styleAll", [sec("hero", "h", "center"), timelineSec("vertical", 12, "t12", { items })], THEME(style));
    const out: unknown[] = [];
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("DOM.enable");
    await cdp.send("CSS.enable");
    for (const width of [1100, 768, 390]) {
      await preview(page, "styleAll", width);
      await page.evaluate(() => document.fonts.ready);
      const rows = await page.evaluate(() =>
        [...document.querySelectorAll<HTMLElement>(".lp-ind-tli")].map((li) => {
          const yr = li.querySelector<HTMLElement>(".lp-ind-tyr")!;
          const cs = getComputedStyle(yr);
          const r = yr.getBoundingClientRect();
          const rg = document.createRange();
          rg.selectNodeContents(yr);
          const t = rg.getBoundingClientRect();
          return { y: yr.textContent, ff: cs.fontFamily.slice(0, 60), fs: cs.fontSize, ls: cs.letterSpacing, ws: cs.whiteSpace, colW: +r.width.toFixed(2), textW: +t.width.toFixed(2), sw: yr.scrollWidth, cw: yr.clientWidth, h: +r.height.toFixed(1), lh: cs.lineHeight };
        }),
      );
      const { root } = await cdp.send("DOM.getDocument", { depth: 0 });
      const { nodeIds } = await cdp.send("DOM.querySelectorAll", { nodeId: root.nodeId, selector: ".lp-ind-tyr" });
      const fonts: string[] = [];
      for (const nodeId of nodeIds) {
        const f = await cdp.send("CSS.getPlatformFontsForNode", { nodeId });
        fonts.push(f.fonts.map((x) => `${x.familyName}:${x.glyphCount}`).join("+"));
      }
      out.push({ width, rows: rows.map((r, i) => ({ ...r, fonts: fonts[i] })) });
    }
    throw new Error(`DIAG ${style} ${JSON.stringify(out)}`);
  });

  // 年は、全角 4 字(◯◯◯◯)・「2024」が 1 行(幅 1100・768・390)。6 字までの年(令和6年・2024年春・2024年4月)は、折り返しても年の列・項目からはみ出さない
  test(`F4. ${style}・幅 1100/768/390: 4 字の年は 1 行・6 字までの年は列からはみ出さない`, async ({ page }) => {
    await resetPage("styleAll");
    const years = ["2024", "◯◯◯◯", "令和6年", "2024年春", "2024年4月", "令和6年4月"];
    const items = years.map((y, i) => ({ ...tlItem(i), year: y }));
    await install("styleAll", [sec("hero", "h", "center"), timelineSec("vertical", 6, "t6", { items }), timelineSec("vertical", 8, "t8", { items: [...items, ...items.slice(0, 2)] })], THEME(style));
    for (const width of [1100, 768, 390]) {
      await preview(page, "styleAll", width);
      await page.evaluate(() => document.fonts.ready);
      const rows = await page.evaluate((w) =>
        [...document.querySelectorAll<HTMLElement>(".lp-ind-tli")].map((li) => {
          const yr = li.querySelector<HTMLElement>(".lp-ind-tyr")!;
          const dot = li.querySelector<HTMLElement>(".lp-ind-tdot")!.getBoundingClientRect();
          const cs = getComputedStyle(yr);
          const r = yr.getBoundingClientRect();
          const lr = li.getBoundingClientRect();
          return { year: yr.textContent!, size: cs.fontSize, lines: Math.round(r.height / parseFloat(cs.lineHeight)), over: yr.scrollWidth - yr.clientWidth, out: Math.max(lr.left - r.left, r.right - lr.right), intoDot: w >= 768 ? r.right - dot.left : -1 };
        }),
      width);
      expect(rows.length).toBeGreaterThanOrEqual(14);
      for (const r of rows) {
        const what = `幅 ${width}・年「${r.year}」(${r.size})`;
        if ([...r.year].length <= 4) expect(r.lines, `${what}: 4 字までは 1 行`).toBe(1);
        expect(r.over, `${what}: 年の枠からはみ出さない`).toBeLessThanOrEqual(0.5);
        expect(r.out, `${what}: 項目からはみ出さない`).toBeLessThanOrEqual(0.5);
        expect(r.intoDot, `${what}: 点にかからない`).toBeLessThanOrEqual(0.5);
        if (width >= 768) expect(r.size).toBe("24px");
      }
    }
  });

  test(`F5. ${style}: 年表(文章)の本文は 15px・行間 1.8(幅 390・1100)`, async ({ page }) => {
    await resetPage("styleAll");
    await install("styleAll", [sec("hero", "h", "center"), timelineSec("story", 4, "st")], THEME(style));
    for (const width of [390, 1100]) {
      await preview(page, "styleAll", width);
      const m = await page.locator(".lp-ind-sli .lp-ind-tc > p").evaluateAll((els) => els.map((e) => [getComputedStyle(e).fontSize, parseFloat(getComputedStyle(e).lineHeight)] as const));
      expect(m.length).toBeGreaterThanOrEqual(4);
      for (const [size, lh] of m) {
        expect(size, `幅 ${width}`).toBe("15px");
        expect(lh).toBeCloseTo(27, 1);
      }
    }
  });
}

// ---- F6 ----
for (const style of LP_STYLE_IDS) {
  test(`F6. ${style}: 札の行のラベルは 12px 以上・太さ 600・地に対して 4.5:1 以上。表の見出し(スマホ)は 12px 以上・4.5:1 以上で、--lp-muted より濃い。英字ラベルは 12px 以上(幅 390・1100)`, async ({ page }) => {
    await resetPage("styleAll");
    await install("styleAll", [sec("hero", "h", "center"), worksSec("grid", 9, "wg"), worksSec("table", 9, "wt")], THEME(style));
    for (const width of [390, 1100]) {
      await preview(page, "styleAll", width);
      const m = await page.evaluate(`(() => { ${BROWSER_COLOR}
        const info = (el) => { const cs = getComputedStyle(el); return { px: parseFloat(cs.fontSize), w: cs.fontWeight, fg: parse(cs.color), bg: bgOf(el) }; };
        const muted = (el) => parse(getComputedStyle(el).getPropertyValue("--lp-muted"));
        const th = document.querySelector(".lp-ind-wthead th");
        return { k: [...document.querySelectorAll(".lp-wf-k")].map(info), th: th && getComputedStyle(th).display !== "none" ? { ...info(th), muted: muted(th) } : null, eyebrow: [...document.querySelectorAll(".lp-eyebrow")].map((e) => parseFloat(getComputedStyle(e).fontSize)) };
      })()`) as { k: { px: number; w: string; fg: never; bg: never }[]; th: { px: number; fg: never; bg: never; muted: never } | null; eyebrow: number[] };
      expect(m.k.length).toBeGreaterThanOrEqual(2);
      for (const k of m.k) {
        expect(k.px).toBeGreaterThanOrEqual(12);
        expect(k.w).toBe("600");
        expect(ratio(k.fg, k.bg)).toBeGreaterThanOrEqual(4.5);
      }
      for (const px of m.eyebrow) expect(px, "英字ラベル").toBeGreaterThanOrEqual(12);
      if (width === 390) {
        expect(m.th, "スマホは表の見出しが出る").not.toBeNull();
        expect(m.th!.px).toBeGreaterThanOrEqual(12);
        expect(ratio(m.th!.fg, m.th!.bg)).toBeGreaterThanOrEqual(4.5);
        expect(ratio(m.th!.fg, m.th!.bg), "--lp-muted より濃い").toBeGreaterThanOrEqual(ratio(m.th!.muted, m.th!.bg));
      }
    }
  });
}

// ---- F7 ----
for (const style of LP_STYLE_IDS) {
  test(`F7. ${style}: 写真なしの帯は、左右の余白がカードの中身と同じ・種類は右端に --lp-fs-small(13px)・帯の下の札で種類をくり返さない(幅 390・1100)`, async ({ page }) => {
    await resetPage("styleAll");
    await install("styleAll", [sec("hero", "h", "center"), worksSec("grid", 6, "wg", { items: Array.from({ length: 6 }, (_, i) => workItem(i)) })], THEME(style));
    for (const width of [390, 1100]) {
      await preview(page, "styleAll", width);
      const cards = await page.evaluate(() =>
        [...document.querySelectorAll<HTMLElement>(".lp-ind-wcard")].map((li) => {
          const strip = li.querySelector<HTMLElement>(".lp-ind-wface-in")!;
          const body = li.querySelector<HTMLElement>(".lp-ind-wbody")!;
          const kind = strip.querySelector<HTMLElement>(".lp-ind-wkind");
          const sr = strip.getBoundingClientRect();
          const spad = parseFloat(getComputedStyle(strip).paddingRight);
          const text = li.innerText;
          return {
            padL: getComputedStyle(strip).paddingLeft,
            bodyPadL: getComputedStyle(body).paddingLeft,
            padR: getComputedStyle(strip).paddingRight,
            bodyPadR: getComputedStyle(body).paddingRight,
            kindRight: kind ? sr.right - spad - kind.getBoundingClientRect().right : null,
            kindPx: kind ? getComputedStyle(kind).fontSize : null,
            smallPx: (() => { const d = document.createElement("div"); d.style.cssText = "position:absolute;visibility:hidden;font-size:var(--lp-fs-small, 13px)"; li.append(d); const v = getComputedStyle(d).fontSize; d.remove(); return v; })(),
            kindText: kind?.textContent ?? "",
            twice: (text.match(/内装|外装/g) ?? []).length,
          };
        }),
      );
      expect(cards).toHaveLength(6);
      for (const c of cards) {
        expect(c.padL, `幅 ${width}: 左`).toBe(c.bodyPadL);
        expect(c.padR, `幅 ${width}: 右`).toBe(c.bodyPadR);
        expect(Math.abs(c.kindRight ?? 99), "種類は右端").toBeLessThanOrEqual(1);
        expect(c.kindPx, "種類は --lp-fs-small").toBe(c.smallPx);
        expect(c.twice, `種類「${c.kindText}」は 1 回だけ`).toBe(1);
      }
    }
  });
}

// ---- F8・F10・F15(札の列) ----
const tagName = (i: number, key: "A" | "B") => `${key === "A" ? "業種" : "種類"}${i + 1}の名前`;
const manyTags = () => Array.from({ length: 16 }, (_, i) => ({ ...workItem(i), tagA: tagName(i % 8, "A"), tagB: tagName(i % 8, "B") }));

for (const style of LP_STYLE_IDS) {
  test(`F8. ${style}・幅 1100: 白・灰のお店は、選んだ札の縁(2px)が文字色。色味のあるお店(紺)は、いままでの色のまま`, async ({ page }) => {
    await resetPage("styleAll");
    for (const [name, color] of [["白", WHITE], ["灰", GRAY], ["紺", NAVY]] as const) {
      await install("styleAll", [sec("hero", "h", "center"), worksSec("grid", 9, "wg")], THEME(style, color));
      await preview(page, "styleAll", 1100);
      const m = (await page.evaluate(`(() => { ${BROWSER_COLOR}
        const l = document.querySelector(".lp-wf-in:checked + label"); const cs = getComputedStyle(l);
        const fg = parse(getComputedStyle(document.querySelector("[data-lp-root]")).getPropertyValue("--lp-fg") || "#000");
        return { border: parse(cs.borderTopColor), bw: parseFloat(cs.borderTopWidth), fg, bg: bgOf(l.closest(".lp-works")) };
      })()`)) as { border: { r: number; g: number; b: number; a: number }; bw: number; fg: { r: number; g: number; b: number; a: number }; bg: { r: number; g: number; b: number; a: number } };
      const same = ratio(m.border, m.fg) < 1.01;
      if (name === "紺" && style !== "pop") expect(same, `${name}: 縁は文字色にしない`).toBe(false);
      if (name !== "紺") {
        expect(same, `${name}: 縁は文字色`).toBe(true);
        expect(m.bw).toBeGreaterThanOrEqual(2);
        expect(ratio(m.border, m.bg), `${name}: 縁と地の比`).toBeGreaterThanOrEqual(3);
      }
    }
  });

  test(`F15. ${style}: スマホ(幅 390)の札の列は画面の右端まで届き、右の札が半分切れて見える。全部見える札は 2 個以上・ページに横スクロールなし。PC は変わらない`, async ({ page }) => {
    await resetPage("styleAll");
    await install("styleAll", [sec("hero", "h", "center"), worksSec("grid", 16, "wg", { items: manyTags() })], THEME(style));
    await preview(page, "styleAll", 390);
    const m = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>(".lp-wf-chips")].map((row) => {
        const r = row.getBoundingClientRect();
        const labels = [...row.querySelectorAll<HTMLElement>("label")].map((l) => l.getBoundingClientRect());
        const full = labels.filter((l) => l.left >= 0 && l.right <= innerWidth).length;
        const cut = labels.find((l) => l.right > innerWidth && l.left < innerWidth);
        return { left: r.left, right: r.right, full, cutVisible: cut ? innerWidth - cut.left : 0, pad: getComputedStyle(row.querySelector("label")!).paddingLeft, scrolls: row.scrollWidth > row.clientWidth };
      }),
    );
    expect(m.length).toBe(2);
    for (const r of m) {
      expect(r.left).toBeLessThanOrEqual(0.5);
      expect(r.right).toBeGreaterThanOrEqual(389.5);
      expect(r.cutVisible, "切れた札が 8px 以上見える").toBeGreaterThanOrEqual(8);
      expect(r.full).toBeGreaterThanOrEqual(2);
      expect(r.scrolls).toBe(true);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    await preview(page, "styleAll", 1100);
    for (const r of await page.evaluate(() => [...document.querySelectorAll<HTMLElement>(".lp-wf-chips")].map((row) => ({ ml: getComputedStyle(row).marginLeft, pl: getComputedStyle(row).paddingLeft })))) {
      expect(r.ml).toBe("0px");
      expect(r.pl).toBe("0px");
    }
  });
}

test("F10. 札の列の名前は「{軸の名前}でしぼりこむ」。列に来た焦点は内側 2px の文字色の輪で、ページの横幅を超えない", async ({ page }) => {
  await resetPage("styleAll");
  await install("styleAll", [sec("hero", "h", "center"), worksSec("grid", 16, "wg", { items: manyTags() })], THEME("natural"));
  await preview(page, "styleAll", 390);
  await expect(page.getByRole("group", { name: "業種でしぼりこむ" })).toHaveCount(1);
  await expect(page.getByRole("group", { name: "種類でしぼりこむ" })).toHaveCount(1);
  // 空の軸の名前は「しぼりこむ」
  await install("styleAll", [sec("hero", "h", "center"), worksSec("grid", 16, "wg", { items: manyTags(), axisLabels: ["", "種類"] })], THEME("natural"));
  await preview(page, "styleAll", 390);
  await expect(page.getByRole("group", { name: "しぼりこむ", exact: true })).toHaveCount(1);
  // キーボードで操作したあとの焦点は :focus-visible
  await page.keyboard.press("Tab");
  const ring = await page.locator(".lp-wf-chips").first().evaluate((el) => {
    (el as HTMLElement).tabIndex = -1;
    (el as HTMLElement).focus();
    const cs = getComputedStyle(el);
    return { focus: el.matches(":focus-visible"), width: cs.outlineWidth, offset: cs.outlineOffset, style: cs.outlineStyle };
  });
  expect(ring.focus).toBe(true);
  expect([ring.width, ring.offset, ring.style]).toEqual(["2px", "-2px", "solid"]);
});

// ---- F9 ----
test("F9. 「ほかの事例も見る」を開いたあとの戻す文言は、新方式は「表示を減らす」。従来方式は「最初の N 件だけにもどす」のまま", async ({ page }) => {
  await resetPage("styleAll");
  await install("styleAll", [sec("hero", "h", "center"), worksSec("grid", 9, "wg")], THEME("natural"));
  await preview(page, "styleAll", 1100);
  await expect(page.locator(".lp-wf-more-off")).toHaveText("表示を減らす");
  await install("styleAll", [sec("hero", "h", "center"), worksSec("grid", 9, "wg")], { style: undefined, font: "sans" });
  await preview(page, "styleAll", 1100);
  await expect(page.locator(".lp-wf-more-off")).toHaveText(/^最初の \d+ 件だけにもどす$/);
});

// ---- F14 ----
test("F14. clients(種類ごと): 「その他」の組があるとき、種類なしの項目はそこに入り、見出し「その他」は 1 つ。全項目の数は同じ。従来方式は今のまま(2 つ)", async ({ page }) => {
  await resetPage("styleAll");
  const items = [
    { name: "法人 A", kind: "法人", logo: null },
    { name: "その他 A", kind: "その他", logo: null },
    { name: "種類なし A", kind: "", logo: null },
    { name: "法人 B", kind: "法人", logo: null },
    { name: "種類なし B", kind: "", logo: null },
  ];
  const doc = () => [sec("hero", "h", "center"), sec("clients", "cl", "kinds", { heading: "お取引先", items })];
  await install("styleAll", doc(), THEME("natural"));
  await preview(page, "styleAll", 1100);
  expect(await page.locator(".lp-ind-kgrp-h").allTextContents()).toEqual(["法人", "その他"]);
  await expect(page.locator(".lp-ind-kn li")).toHaveCount(5);
  expect(await page.locator(".lp-ind-kgrp").nth(1).locator("li").allTextContents()).toEqual(["その他 A", "種類なし A", "種類なし B"]);
  await install("styleAll", doc(), { style: undefined, font: "sans" });
  await preview(page, "styleAll", 1100);
  expect(await page.locator(".lp-ind-kgrp-h").allTextContents()).toEqual(["法人", "その他", "その他"]);
  await expect(page.locator(".lp-ind-kn li")).toHaveCount(5);
});

