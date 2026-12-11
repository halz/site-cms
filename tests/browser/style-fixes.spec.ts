// スタイル(P5a)のレビュー・QA の指摘の修正を、本物の Chromium で確かめる:
//  ・項目の見出し・大きな数字・太い字の、計算後の文字の大きさ・太さが、スタイルのトークンどおり(5 スタイル × 幅 1100・390)
//  ・--lp-hl(蛍光マーカーの黄)を地にする所の上の文字は、4.5:1 以上(ポップ × スタイルの色・プリセット 8 色・お店の色。他のスタイルも)
//  ・和・クラシックの章の番号(其の一・其の二…)が、公開・プレビュー・編集画面(並べ替え・複製・非表示・削除のあと)で、同じ順に増える
//  ・ポップの見出しのマーカーは、折り返した各行に付く / 小さなメインビジュアルのラベルは文字の幅 / 力強い系の見出しと注の寄せ
import type { Page } from "@playwright/test";
import { contrast } from "@/lp/core/color";
import { ALL_COLORS } from "@/lp/core/__tests__/colors";
import { LP_COLOR_REASON_TEXT } from "@/lp/core/correction";
import { LP_STYLE_IDS, LP_STYLES } from "@/lp/core/style";
import { expect, openDb, openEditor, publishDirect, resetPage, savedProps, setSavedProp, test, waitSaved } from "./fixtures";
import { PAGE_ID, PAGE_SLUG, type PageKind, pageDoc } from "./docs";

type Theme = Record<string, unknown>;
/** 下書きのスタイルなどを、画面を通さずに書き換える */
async function setTheme(kind: PageKind, patch: Theme) {
  const c = await openDb();
  const r = await c.execute({ sql: "select draft from lp_pages where id = ?", args: [PAGE_ID[kind]] });
  const doc = JSON.parse(String(r.rows[0].draft)) as { theme: Theme };
  await c.execute({ sql: "update lp_pages set draft = ? where id = ?", args: [JSON.stringify({ ...doc, theme: { ...doc.theme, ...patch } }), PAGE_ID[kind]] });
  c.close();
}
/** 全部の種類・デザイン案のページを、プレビューで開く */
async function openAll(page: Page, patch: Theme, width = 1100, prepare?: () => Promise<void>) {
  await resetPage("styleAll");
  await prepare?.();
  await setTheme("styleAll", { style: "natural", color: { kind: "style" }, font: "style", ...patch });
  await page.setViewportSize({ width, height: 900 });
  await page.goto(`/admin/lp-preview/${PAGE_ID.styleAll}`);
  await expect(page.locator("[data-lp-root]")).toHaveAttribute("data-lp-style", String(patch.style ?? "natural"));
}

const toHex = (rgb: string) => {
  const m = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(rgb)!;
  return "#" + [m[1], m[2], m[3]].map((x) => Number(x).toString(16).padStart(2, "0")).join("");
};

// ---- 項目の見出し・大きな数字・太い字 ----

test.describe("項目の見出し・数字の文字の大きさは、スタイルのトークンにつながっている", () => {
  /** 数字の個数を 3 つにする(4 つ以上は、列に収まる大きさが先に効く。3 つ以下は --lp-fs-num まで大きくなる) */
  async function threeStats() {
    for (const v of ["row", "band", "photo"]) {
      const items = ((await savedProps("styleAll", `a-stats-${v}`)).items as unknown[]).slice(0, 3);
      await setSavedProp("styleAll", `a-stats-${v}`, "items", items);
    }
  }
  for (const style of LP_STYLE_IDS) {
    test(`${style}: 見出し(lp-h3)= --lp-fs-h3・数字(lp-stat)は --lp-fs-num まで・太字(lp-strong)= --lp-fw-strong`, async ({ page }) => {
      for (const width of [1100, 390]) {
        await openAll(page, { style, density: "normal" }, width, threeStats);
        const r = await page.evaluate(() => {
          const root = document.querySelector("[data-lp-root]")!;
          const px = (expr: string) => {
            const d = document.createElement("div");
            d.style.cssText = `position:absolute;visibility:hidden;font-size:${expr}`;
            root.appendChild(d);
            const v = parseFloat(getComputedStyle(d).fontSize);
            d.remove();
            return v;
          };
          const rv = (n: string) => getComputedStyle(root).getPropertyValue(n).trim();
          const sizes = (sel: string) => [...document.querySelectorAll(sel)].map((e) => parseFloat(getComputedStyle(e).fontSize));
          const weights = (sel: string) => [...document.querySelectorAll(sel)].map((e) => getComputedStyle(e).fontWeight);
          const fams = (sel: string) => [...document.querySelectorAll(sel)].map((e) => getComputedStyle(e).fontFamily);
          return {
            h3: px("var(--lp-fs-h3)"),
            num: px("var(--lp-fs-num)"),
            fwHead: rv("--lp-fw-head"),
            fwStrong: rv("--lp-fw-strong"),
            fontHead: rv("--lp-font-head"),
            h3Sizes: sizes(".lp-h3"),
            // 沿革(timeline)の題(.lp-ind-tc の h3)は、P8 の前の修正 F4 で太さ 600 と決まっている
            h3Weights: weights(".lp-h3:not(.lp-ind-tc > h3)"),
            h3Fams: fams(".lp-h3"),
            statSizes: sizes(".lp-stat"),
            // 数字の大きさの期待値 = min(max(スタイルの大きさ, 下限), 列に収まる大きさ)(CSS の計算結果を、枠の中の見えない要素の font-size で読む)
            statExpected: [...document.querySelectorAll<HTMLElement>(".lp-stat")].map((p) => {
              const probe = (css: string) => {
                const e = document.createElement("i");
                e.style.fontSize = css;
                p.appendChild(e);
                const v = parseFloat(getComputedStyle(e).fontSize);
                e.remove();
                return v;
              };
              return Math.min(Math.max(probe("var(--lp-fs-num)"), probe(window.innerWidth >= 768 ? "var(--lp-stat-floor-pc)" : "var(--lp-stat-floor-sp)")), probe("var(--lp-stat-fit)"));
            }),
            strongWeights: weights(".lp-strong"),
          };
        });
        const tag = `${style}/${width}px`;
        expect(r.h3, tag).toBe(parseFloat(LP_STYLES[style].size.h3));
        // 流れのステップ・理由のカード・料金のカテゴリ・人・スタッフ・店名: 項目の見出しの全部
        expect(r.h3Sizes.length, tag).toBeGreaterThanOrEqual(10);
        for (const s of r.h3Sizes) expect(s, `${tag} 項目の見出し`).toBeCloseTo(r.h3, 1);
        for (const w of r.h3Weights) expect(w, tag).toBe(r.fwHead);
        for (const f of r.h3Fams) expect(f, tag).toBe(r.fontHead);
        // 数字: --lp-fs-num を超えない。広い画面では、いちばん長い数字の字数から決まる「列に収まる大きさ」まで(P6b。core/stat-fit.ts)。
        // ここの内容は、◯ を使った長い既定の数字(「◯,◯◯◯」)なので、--lp-fs-num より小さいことがある。短い数字がちょうど --lp-fs-num になることは、density-c.spec.ts で確かめる
        expect(r.statSizes.length, tag).toBeGreaterThanOrEqual(3);
        for (const s of r.statSizes) expect(s, `${tag} 数字`).toBeLessThanOrEqual(r.num + 0.01);
        // 大きさは、期待値(min(max(スタイルの大きさ, 下限), 収まる大きさ))とちょうど同じ。「◯,◯◯◯」は広いので、収まる大きさのほうが小さいことがある
        r.statSizes.forEach((sz, i) => expect(sz, `${tag} 数字 ${i + 1}`).toBeCloseTo(r.statExpected[i], 1));
        // 行の名前・問い・お知らせの題など: 太さは --lp-fw-strong
        expect(r.strongWeights.length, tag).toBeGreaterThanOrEqual(5);
        for (const w of r.strongWeights) expect(w, tag).toBe(r.fwStrong);
      }
    });
  }

  test("力強い・カタログの数字は最大 56px(従来の 64px ではない)。ミニマル 16px・ポップ 18px の項目の見出し", async ({ page }) => {
    await openAll(page, { style: "bold" }, 1100, threeStats);
    const max = await page.evaluate(() => Math.max(...[...document.querySelectorAll(".lp-stat")].map((e) => parseFloat(getComputedStyle(e).fontSize))));
    expect(max).toBeLessThanOrEqual(56.01);
    expect(max).toBeGreaterThan(40);
    for (const [style, size] of [["minimal", 16], ["pop", 18]] as const) {
      await openAll(page, { style });
      const sizes = await page.evaluate(() => [...document.querySelectorAll(".lp-h3")].map((e) => parseFloat(getComputedStyle(e).fontSize)));
      expect(sizes.length).toBeGreaterThanOrEqual(10);
      for (const s of sizes) expect(s, style).toBe(size);
    }
  });
});

// ---- 蛍光マーカー(--lp-hl)の上の文字 ----

// 色の一覧は、純関数のテスト(core/__tests__/style.test.ts)と同じもの(スタイルの標準色 1 + プリセット 8 + お店の色 31 = 40 通り)

/** ページの中で、--lp-hl を地(背景・マーカーの太い下線)にしている要素と、その上の文字の色との比 */
async function hlContrasts(page: Page) {
  const hits = await page.evaluate(() => {
    const out: { kind: string; text: string; color: string; hl: string }[] = [];
    const rootStyle = getComputedStyle(document.querySelector("[data-lp-root]")!);
    const probe = document.createElement("div");
    probe.style.cssText = "position:absolute;visibility:hidden;color:var(--lp-hl)";
    document.querySelector("[data-lp-root]")!.appendChild(probe);
    const hl = getComputedStyle(probe).color;
    probe.remove();
    void rootStyle;
    for (const el of document.querySelectorAll("[data-lp-root] *")) {
      const cs = getComputedStyle(el);
      if (cs.backgroundColor === hl) out.push({ kind: "背景", text: (el.textContent ?? "").slice(0, 10), color: cs.color, hl });
      if (cs.textDecorationLine.includes("underline") && cs.textDecorationColor === hl) out.push({ kind: "マーカー", text: (el.textContent ?? "").slice(0, 10), color: cs.color, hl });
    }
    return out;
  });
  return hits.map((h) => ({ ...h, ratio: contrast(toHex(h.color), toHex(h.hl)) }));
}

test.describe("蛍光マーカーの上の文字は、4.5:1 以上", () => {
  test("ポップ × 色の決め方 40 通り(スタイルの色・プリセット 8 色・お店の色 31 色 = 仕様の 10 色と極端な色): 番号の丸・見出しのマーカー", async ({ page }) => {
    test.setTimeout(400_000);
    expect(ALL_COLORS).toHaveLength(40);
    let seenBadge = false;
    for (const color of ALL_COLORS) {
      await openAll(page, { style: "pop", color });
      const hits = await hlContrasts(page);
      for (const h of hits) expect(h.ratio, `${JSON.stringify(color)} ${h.kind} 「${h.text}」 ${h.color}`).toBeGreaterThanOrEqual(4.5);
      expect(hits.some((h) => h.kind === "マーカー"), JSON.stringify(color)).toBe(true);
      if (hits.some((h) => h.kind === "背景")) seenBadge = true;
    }
    expect(seenBadge).toBe(true); // 番号の丸(01・02・03)が、実際にページに出ている
  });

  test("ほかの 4 スタイルも、--lp-hl を地にする所があれば 4.5:1 以上", async ({ page }) => {
    for (const style of LP_STYLE_IDS.filter((s) => s !== "pop")) {
      for (const color of [{ kind: "style" }, { kind: "preset", id: "rose" }, { kind: "brand", hex: "#ffff00" }]) {
        await openAll(page, { style, color });
        for (const h of await hlContrasts(page)) expect(h.ratio, `${style} ${JSON.stringify(color)} ${h.kind}`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });
});

// ---- ポップの見出し・ラベル ----

test.describe("ポップの見出しとラベル", () => {
  test("見出しが 2 行になると、マーカーは各行に付く(block の背景ではなく、行ごとの太い下線)", async ({ page }) => {
    await resetPage("style");
    await setSavedProp("style", "s2", "heading", "とても長い見出しの文章を入れて、二行以上に折り返す確認をします");
    await setTheme("style", { style: "pop", color: { kind: "style" }, font: "style" });
    await page.setViewportSize({ width: 390, height: 800 });
    await page.goto(`/admin/lp-preview/${PAGE_ID.style}`);
    const h2 = page.locator('[data-lp-root] [data-lp-k~="head"] h2', { hasText: "とても長い見出し" }).first();
    await expect(h2).toBeVisible();
    const m = await h2.evaluate((el) => {
      const cs = getComputedStyle(el);
      return { lines: Math.round(el.getBoundingClientRect().height / parseFloat(cs.lineHeight)), line: cs.textDecorationLine, bg: cs.backgroundImage, style: cs.textDecorationStyle };
    });
    expect(m.lines).toBeGreaterThanOrEqual(2);
    expect(m.line).toContain("underline");
    expect(m.bg).toBe("none"); // 地のグラデーションは、最後の行にしか付かない
  });

  test("小さなメインビジュアルの上の小さなラベル(丸い枠)は、文字の幅に収まり、横いっぱいに伸びない", async ({ page }) => {
    await resetPage("styleAll");
    await setSavedProp("styleAll", "a-hero-compact", "eyebrow", "WELCOME");
    await setTheme("styleAll", { style: "pop", color: { kind: "style" }, font: "style" });
    for (const width of [390, 1100]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(`/admin/lp-preview/${PAGE_ID.styleAll}`);
      const eb = page.locator("[data-lp-root] .lp-eyebrow.lp-nonum").filter({ hasText: "WELCOME" }).first();
      await expect(eb).toBeVisible();
      const w = await eb.evaluate((el) => ({ own: el.getBoundingClientRect().width, parent: el.parentElement!.getBoundingClientRect().width }));
      expect(w.own, `${width}px`).toBeLessThan(w.parent * 0.6);
    }
  });
});

// ---- 力強い・カタログの寄せ ----

test.describe("力強い・カタログ: 見出しは内容の左端にそろい、注・空の案内も左寄せ", () => {
  test("見出しのまとまりが、中央に置かれた箱にならない。メニューの注・空の案内も左寄せ", async ({ page }) => {
    await openAll(page, { style: "bold" });
    const r = await page.evaluate(() => {
      const heads = [...document.querySelectorAll('[data-lp-root] [data-lp-k~="head"]')];
      const out: string[] = [];
      for (const h of heads) {
        const sec = h.closest("section");
        if (!sec) continue;
        const hr = h.getBoundingClientRect();
        // 見出しのまとまりの左端は、同じセクションの中身(最初の子孫の「枠」)の左端と同じ
        const parent = h.parentElement!;
        const inner = parent.getBoundingClientRect().left + parseFloat(getComputedStyle(parent).paddingLeft);
        if (Math.abs(hr.left - inner) > 1) out.push(`見出しが左端にない: ${h.textContent?.slice(0, 10)} ${hr.left} vs ${inner}`);
      }
      const aligned = [...document.querySelectorAll(".lp-aligned")].map((e) => getComputedStyle(e).textAlign);
      return { out, aligned };
    });
    expect(r.out).toEqual([]);
    expect(r.aligned.length).toBeGreaterThan(0);
    for (const a of r.aligned) expect(a).toBe("left");
  });

  test("中央寄せのスタイル(ナチュラル)では、注・空の案内は中央寄せのまま", async ({ page }) => {
    await openAll(page, { style: "natural" });
    const aligned = await page.evaluate(() => [...document.querySelectorAll(".lp-aligned")].map((e) => getComputedStyle(e).textAlign));
    expect(aligned.length).toBeGreaterThan(0);
    for (const a of aligned) expect(a).toBe("center");
  });
});

// ---- 和・クラシックの章の番号 ----

/** セクションの上から数えた「其の○」(1 から 99 までの漢数字) */
const kanji = (n: number) => {
  const d = "〇一二三四五六七八九";
  if (n < 10) return d[n];
  const t = Math.floor(n / 10);
  return (t === 1 ? "" : d[t]) + "十" + (n % 10 ? d[n % 10] : "");
};

/**
 * 英字ラベル(selector)の、描かれた文字(CSS の ::before の「其の一」も含む)。
 * 文字は疑似要素なので DOM からは読めない。ブラウザが作る「アクセシビリティの木」(支援技術に渡る文字)から読む
 */
async function renderedTexts(page: Page, selector: string): Promise<string[]> {
  const cdp = await page.context().newCDPSession(page);
  try {
    await cdp.send("DOM.enable");
    await cdp.send("Accessibility.enable");
    const { root } = await cdp.send("DOM.getDocument", { depth: 0 });
    const { nodeIds } = await cdp.send("DOM.querySelectorAll", { nodeId: root.nodeId, selector });
    const backend: number[] = [];
    for (const nodeId of nodeIds) backend.push((await cdp.send("DOM.describeNode", { nodeId })).node.backendNodeId);
    const { nodes } = await cdp.send("Accessibility.getFullAXTree");
    const byId = new Map(nodes.map((n) => [n.nodeId, n]));
    const byBackend = new Map(nodes.filter((n) => n.backendDOMNodeId !== undefined).map((n) => [n.backendDOMNodeId, n]));
    const text = (n: (typeof nodes)[number] | undefined): string => {
      if (!n) return "";
      if (n.role?.value === "StaticText") return String(n.name?.value ?? "");
      return (n.childIds ?? []).map((id) => text(byId.get(id))).join("");
    };
    return backend.map((b) => text(byBackend.get(b)));
  } finally {
    await cdp.detach();
  }
}
const chapter = (t: string) => /^其の([一二三四五六七八九十]+)/.exec(t)?.[1] ?? null;

test.describe("和・クラシックの章の番号(其の一・其の二…)", () => {
  test("プレビューと公開ページ: 上から 其の一・其の二… と増える。メインビジュアルの英字ラベルは数えず、番号も付けない", async ({ page }) => {
    await resetPage("styleAll");
    await setSavedProp("styleAll", "a-hero-compact", "eyebrow", "WELCOME");
    await setTheme("styleAll", { style: "classic", color: { kind: "style" }, font: "style" });
    await publishDirect("styleAll");
    for (const url of [`/admin/lp-preview/${PAGE_ID.styleAll}`, `/${PAGE_SLUG.styleAll}`]) {
      await page.goto(url);
      await expect(page.locator("[data-lp-root]")).toHaveAttribute("data-lp-style", "classic");
      // 番号を振る種類だけに番号が付く(連絡先・キャンペーン・インスタグラムの英字ラベルは番号なし)。番号の付いたものが 1 つずつ増える
      const labels = (await renderedTexts(page, ".lp-eyebrow:not(.lp-nonum)")).map(chapter).filter((x) => x !== null);
      expect(labels.length, url).toBeGreaterThanOrEqual(15);
      expect(labels, url).toEqual(labels.map((_, i) => kanji(i + 1))); // 全部が「一」ではなく、1 つずつ増える
      // メインビジュアルのラベル(WELCOME)には、番号が付かない
      const hero = await renderedTexts(page, ".lp-eyebrow.lp-nonum");
      expect(hero.length).toBeGreaterThan(0);
      for (const t of hero) expect(t, url).not.toContain("其の");
    }
  });

  test("編集画面: 並べ替え・複製・非表示・削除のあとも、見えているセクションの順に 1 つずつ増え、プレビューと同じ番号になる", async ({ page }) => {
    await resetPage("style");
    await setTheme("style", { style: "classic", color: { kind: "style" }, font: "style" });
    // 英字ラベルのあるセクション 4 つ(料金・数字・流れ・料金)を、s1〜s4 として入れる
    {
      const c = await openDb();
      const doc = JSON.parse(String((await c.execute({ sql: "select draft from lp_pages where id = ?", args: [PAGE_ID.style] })).rows[0].draft)) as { sections: { id: string; type: string }[] };
      const all = pageDoc("styleAll").sections;
      doc.sections = ["price", "stats", "flow", "price"].map((t, i) => ({ ...all.find((x) => x.type === t)!, id: `s${i + 1}` })) as never;
      await c.execute({ sql: "update lp_pages set draft = ? where id = ?", args: [JSON.stringify(doc), PAGE_ID.style] });
      c.close();
    }
    await openEditor(page, "style");
    const sec = (id: string) => page.locator(`[data-section-id="${id}"]`);
    const ops = (id: string, name: string) => sec(id).locator("[data-lp-opsbar]").getByRole("button", { name, exact: true });
    const select = async (id: string) => {
      await sec(id).scrollIntoViewIfNeeded();
      await sec(id).locator("[contenteditable]").first().click(); // 中の文字の欄を押して、セクションを選ぶ
      await expect(sec(id).locator("[data-lp-opsbar]")).toBeVisible();
    };
    /** 編集画面の、見えているセクションの章の番号(上から) */
    const editorLabels = async () => (await renderedTexts(page, '[data-lp-canvas] [data-section-id]:not([data-lp-hidden]) .lp-eyebrow:not(.lp-nonum)')).map(chapter);
    const sequence = (n: number) => Array.from({ length: n }, (_, i) => kanji(i + 1));
    /** 操作のあと、画面が描き直されて、n 個が 其の一〜 と並ぶまで待つ */
    const expectCounting = async (why: string, count: number) => {
      await expect.poll(editorLabels, { message: why }).toEqual(sequence(count));
      return count;
    };
    const first = (await editorLabels()).length;
    await expectCounting("最初", first);
    expect(first).toBeGreaterThanOrEqual(3);

    // 並べ替え: 1 つめ(s1)を下へ
    await select("s1");
    await ops("s1", "下へ").click();
    await expectCounting("並べ替えたあと", first);
    // 非表示: 非表示のセクションには番号が出ず、数えない(公開ページに出ないため)
    await select("s2");
    await ops("s2", "非表示にする").click();
    await expect(sec("s2")).toHaveAttribute("data-lp-hidden", "");
    for (const t of await renderedTexts(page, '[data-section-id="s2"] .lp-eyebrow')) expect(t).not.toContain("其の");
    await expectCounting("非表示にしたあと", first - 1);
    // 複製(足した直後)
    await select("s3");
    await ops("s3", "複製").click();
    await expectCounting("複製したあと", first);
    // 削除
    await select("s3");
    await ops("s3", "削除").click();
    await expectCounting("削除したあと", first - 1);
    // 表示に戻す
    await select("s2");
    await ops("s2", "表示する").click();
    await expectCounting("表示に戻したあと", first);

    // 保存して、プレビュー(= 公開ページと同じ描き方)を開くと、同じ数・同じ番号
    await waitSaved(page);
    const edit = await editorLabels();
    await page.goto(`/admin/lp-preview/${PAGE_ID.style}`);
    const preview = (await renderedTexts(page, ".lp-eyebrow:not(.lp-nonum)")).map(chapter);
    expect(preview).toEqual(edit);
  });
});

// ---- お店の色の入力・スタイルの小さな絵 ----

test.describe("スタイルの設定の小さな修正", () => {
  test.beforeEach(async ({ page }) => {
    await resetPage("style");
    await openEditor(page, "style");
  });
  const saved = async () => {
    const c = await openDb();
    const r = await c.execute({ sql: "select draft from lp_pages where id = ?", args: [PAGE_ID.style] });
    c.close();
    return (JSON.parse(String(r.rows[0].draft)) as { theme: { color?: { kind: string; hex?: string } } }).theme.color;
  };

  test("色コードの前後に空白がある値(例「 #FB8C00 」)を貼っても、空白を除いて受け取る(7 文字で切れない)", async ({ page }) => {
    await page.locator('[data-color-kind="brand"]').click();
    const hex = page.getByRole("textbox", { name: "お店の色(6 桁の色コード)" });
    for (const pasted of [" #FB8C00 ", "\t#FB8C00\n", "# FB8C00", "  FB8C00  "]) {
      await hex.fill("#2e7d32");
      await expect.poll(async () => (await saved())?.hex).toBe("#2e7d32");
      await hex.fill(pasted);
      await expect.poll(async () => (await saved())?.hex, pasted).toBe("#fb8c00");
      await expect(page.getByText("色コードは 6 桁で入力してください")).toHaveCount(0);
    }
  });

  test("色を直した理由の知らせは、支援技術に伝わる(role=status。領域は最初から置いて、中の文だけ出し入れ)", async ({ page }) => {
    await page.locator('[data-color-kind="brand"]').click();
    const region = page.locator('[data-brand-color] [role="status"]');
    await expect(region).toHaveCount(1);
    await expect(region).toBeEmpty();
    await region.evaluate((el) => ((el as HTMLElement & { __same?: boolean }).__same = true));
    const hex = page.getByRole("textbox", { name: "お店の色(6 桁の色コード)" });
    await hex.fill("#ffff00"); // 背景と近い色(線を付ける)・あざやかすぎる(やわらげる)
    await expect(region.locator("[data-brand-adjusted]")).toHaveText(["edge", "chroma"].map((r) => LP_COLOR_REASON_TEXT[r as "edge" | "chroma"]));
    // 同じ領域の中に出る(領域ごと作り直さない = 出たときだけ読まれる)。同じ状態のまま別の色にしても、文は作り直されない
    expect(await region.evaluate((el) => (el as HTMLElement & { __same?: boolean }).__same)).toBe(true);
    const p = region.locator('[data-brand-adjusted="edge"]');
    await p.evaluate((el) => ((el as HTMLElement & { __same?: boolean }).__same = true));
    await hex.fill("#ffee00");
    await expect(region.locator("[data-brand-adjusted]")).toHaveText(["edge", "chroma"].map((r) => LP_COLOR_REASON_TEXT[r as "edge" | "chroma"]));
    expect(await p.evaluate((el) => (el as HTMLElement & { __same?: boolean }).__same)).toBe(true);
    // 直らない色にすると、文は消える(領域は残る)
    await hex.fill("#161616");
    await expect(region).toBeEmpty();
    await expect(region).toHaveCount(1);
  });

  test("スタイルの小さな絵: 「これまでの見た目」と「ナチュラル」を見分けられ、絵の中の文字は途中で切れない", async ({ page }) => {
    const info = await page.evaluate(() => {
      const sample = (id: string) => {
        const el = document.querySelector(`[data-style-option="${id}"] > span`) as HTMLElement;
        const head = (el.querySelector("[data-legacy-heading]") ?? el.firstElementChild) as HTMLElement; // 「これまでの見た目」の絵は、先頭が札・英字ラベル(P5c)
        const cs = getComputedStyle(el);
        const hs = getComputedStyle(head);
        return { text: head.textContent, border: cs.borderTopStyle, family: hs.fontFamily, bg: cs.backgroundColor, clipped: head.scrollWidth > head.clientWidth + 1 || el.scrollWidth > el.clientWidth + 1 };
      };
      return { legacy: sample("legacy"), natural: sample("natural"), all: ["minimal", "natural", "pop", "classic", "bold", "legacy"].map(sample) };
    });
    // 見分け: 点線の枠(これまでの見た目)/ 実線の枠(スタイル)
    expect(info.legacy.border).toBe("dashed");
    expect(info.natural.border).toBe("solid");
    // 文字: 1 つの語が最後まで出ている(「毎日を、て」のように切れない)
    for (const x of info.all) {
      expect(x.text).toBe("見出し");
      expect(x.clipped).toBe(false);
    }
  });
});
