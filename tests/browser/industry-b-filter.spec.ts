// 施工事例(P7b)の絞り込みを、本物の Chromium で確かめる(プレビュー = 公開と同じ描き方):
//  ・クリック: 業種・種類・「すべて」・「ほかの事例も見る」。1 回に絞れる軸は 1 つ(別の軸を選ぶと、重ならずに入れ替わる)。どの札を選んでも 1 件以上残る。列の幅は絞り込んでも変わらない
//  ・キーボード: 矢印キーで札を移る・Tab で「ほかの事例」へ・Space で開閉。選んだ札は ✓ と塗り・触る場所は 44px 以上・フォーカスの輪郭(3px・offset 2px・アクセントの文字色)
//  ・スクリプトなし(JavaScript を止めたブラウザ)でも、同じに動く
//  ・:has() が使えないブラウザ: 札もボタンも出さず、全部の事例を見せる(規則の確認 + 使えないブラウザの見た目の再現)
//  ・件数が少ない・札がない・題名だけ・写真なしの事例
// 写真(INDUSTRY_SHOTS にフォルダーを渡すと、絞り込みの前後・:has() が使えないときの見た目・少ない事例の画像を書き出す。PR の確認用)
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import type { Locator, Page } from "@playwright/test";
import { expect, resetPage, test } from "./fixtures";
import { FREEZE, THEME } from "./industry-docs";
import { workItem, worksSec } from "./industry-b-docs";
import { install, preview, sec } from "./rhythm-docs";

const N = 9;
const items = Array.from({ length: N }, (_, i) => workItem(i, { photo: true, before: true }));
const titles = items.map((x) => x.title);
const INITIAL = { grid: 6, table: 8, compare: 4 } as const;
const VARIANTS = ["grid", "table", "compare"] as const;
/** 絞り込みの前提: 業種 = i % 3(住宅・店舗・公共)・種類 = i % 2(内装・外装) */
const AXIS = { 住宅: (i: number) => i % 3 === 0, 店舗: (i: number) => i % 3 === 1, 公共: (i: number) => i % 3 === 2, 内装: (i: number) => i % 2 === 0, 外装: (i: number) => i % 2 === 1 } as const;
const want = (label: keyof typeof AXIS) => titles.filter((_, i) => AXIS[label](i));

const works = (page: Page, v: string) => page.locator("section.lp-ind-works").filter({ hasText: `T-works-${v}` });
const shown = (w: Locator) => w.locator(".lp-ind-work:visible h3");
const chip = (w: Locator, label: string) => w.locator(".lp-wf label").getByText(label, { exact: true });
const more = (w: Locator) => w.locator("label.lp-wf-more");

/** プレビューを開く。スクリプトなし(JavaScript を止めた)のときは、スタイルの足し込み(スクリプトが要る)をしない: 出現の動きはスクリプトで起こすので、止めていれば最初から見えている */
async function open(page: Page, width = 1100, noScript = false) {
  await preview(page, "styleAll", width);
  if (!noScript) await page.addStyleTag({ content: FREEZE });
}

test.beforeAll(async () => {
  await resetPage("styleAll");
  await install("styleAll", [sec("hero", "h", "center"), ...VARIANTS.map((v) => worksSec(v, N, `w-${v}`, { items }))], THEME("natural"));
});

for (const noScript of [false, true]) {
  test.describe(noScript ? "スクリプトなし(JavaScript を止める)" : "クリックで絞り込む", () => {
    test.use({ javaScriptEnabled: !noScript });

    for (const v of VARIANTS) {
      test(`${v}: 最初の件数・業種・種類(入れ替わる)・すべて・ほかの事例`, async ({ page }) => {
        const init = INITIAL[v];
        await open(page, 1100, noScript);
        const w = works(page, v);
        await expect(w.locator("input.lp-wf-in[data-f=all]")).toBeChecked();
        await expect(shown(w)).toHaveText(titles.slice(0, init));
        await expect(more(w)).toBeVisible();
        await expect(more(w).locator(".lp-wf-more-on")).toHaveText(`ほかの事例も見る（${N - init} 件）`);
        // 業種: 合う事例だけ(最初の件数の制限は、絞り込んでいるときは外れる)。「ほかの事例」のボタンは出ない
        await chip(w, "住宅").click();
        await expect(shown(w)).toHaveText(want("住宅"));
        await expect(more(w)).toBeHidden();
        // 種類: 業種に重ならず、入れ替わる(1 回に 1 つの軸だけ)
        await chip(w, "外装").click();
        await expect(shown(w)).toHaveText(want("外装"));
        await expect(w.locator("input.lp-wf-in:checked")).toHaveCount(1);
        // すべて: もとの件数にもどり、「ほかの事例」が出る
        await chip(w, "すべて").click();
        await expect(shown(w)).toHaveText(titles.slice(0, init));
        await expect(more(w)).toBeVisible();
        // ほかの事例を開く → 全部・文言が変わる・もう一度でもどる
        await more(w).click();
        await expect(shown(w)).toHaveText(titles);
        await expect(more(w).locator(".lp-wf-more-off")).toHaveText(`最初の ${init} 件だけにもどす`);
        await expect(more(w).locator(".lp-wf-more-on")).toBeHidden();
        await more(w).click();
        await expect(shown(w)).toHaveText(titles.slice(0, init));
      });
    }

    test("どの札を選んでも、1 件以上残る(0 件の画面は作れない)", async ({ page }) => {
      await open(page, 1100, noScript);
      const w = works(page, "grid");
      for (const label of Object.keys(AXIS) as (keyof typeof AXIS)[]) {
        await chip(w, label).click();
        const got = await shown(w).count();
        expect(got, `${label}: 1 件以上`).toBeGreaterThanOrEqual(1);
        await expect(shown(w)).toHaveText(want(label));
      }
    });

    test("開いたままのほかの事例は、絞り込んで「すべて」にもどしても開いたまま", async ({ page }) => {
      await open(page, 1100, noScript);
      const w = works(page, "grid");
      await more(w).click();
      await chip(w, "店舗").click();
      await expect(shown(w)).toHaveText(want("店舗"));
      await chip(w, "すべて").click();
      await expect(shown(w)).toHaveText(titles);
    });
  });
}

test.describe("キーボードと、見た目(選んだ札・触る場所・フォーカスの輪郭)", () => {
  test("矢印キーで札を移ると絞り込まれる。Tab で「ほかの事例」へ。Space で開閉", async ({ page }) => {
    await open(page);
    const w = works(page, "grid");
    const radios = w.locator("input.lp-wf-in");
    await expect(radios).toHaveCount(1 + 3 + 2); // すべて・業種 3・種類 2
    await radios.first().focus();
    await page.keyboard.press("ArrowRight"); // 住宅
    await expect(radios.nth(1)).toBeFocused();
    await expect(radios.nth(1)).toBeChecked();
    await expect(shown(w)).toHaveText(want("住宅"));
    for (let i = 0; i < 3; i++) await page.keyboard.press("ArrowRight"); // 店舗・公共・内装(軸をまたいで、続けて移れる)
    await expect(radios.nth(4)).toBeChecked();
    await expect(shown(w)).toHaveText(want("内装"));
    for (let i = 0; i < 4; i++) await page.keyboard.press("ArrowLeft"); // もどって、すべて
    await expect(radios.first()).toBeChecked();
    await expect(shown(w)).toHaveText(titles.slice(0, 6));
    // Tab → ほかの事例(チェックボックス)。Space で開き、もう一度で閉じる
    await page.keyboard.press("Tab");
    const toggle = w.locator("input.lp-wf-more-in");
    await expect(toggle).toBeFocused();
    await page.keyboard.press("Space");
    await expect(shown(w)).toHaveText(titles);
    await page.keyboard.press("Space");
    await expect(shown(w)).toHaveText(titles.slice(0, 6));
    // 札の輪郭: ほかの事例のボタンにもフォーカスの輪郭が出る
    const ring = await more(w).evaluate((el) => {
      const cs = getComputedStyle(el);
      const probe = document.createElement("i");
      probe.style.color = "var(--lp-accent-text)";
      el.append(probe);
      const accent = getComputedStyle(probe).color;
      probe.remove();
      return { w: cs.outlineWidth, st: cs.outlineStyle, off: cs.outlineOffset, color: cs.outlineColor, accent, h: el.getBoundingClientRect().height };
    });
    expect(ring.w).toBe("3px");
    expect(ring.st).toBe("solid");
    expect(ring.off).toBe("2px");
    expect(ring.color).toBe(ring.accent);
    expect(ring.h, "ボタンの高さ").toBeGreaterThanOrEqual(44);
  });

  test("選んだ札は塗り + ✓(色だけで伝えない)。札は 44px 以上・フォーカスの輪郭は 3px・offset 2px・アクセントの文字色", async ({ page }) => {
    await open(page, 390);
    const w = works(page, "grid");
    const radios = w.locator("input.lp-wf-in");
    await radios.first().focus();
    await page.keyboard.press("ArrowRight"); // 住宅(キーボードで移ったので、フォーカスの輪郭が出る)
    const read = (sel: string) =>
      w.locator(sel).first().evaluate((el) => {
        const cs = getComputedStyle(el);
        const r = el.getBoundingClientRect();
        const probe = document.createElement("i");
        probe.style.color = "var(--lp-accent-text)";
        el.append(probe);
        const accent = getComputedStyle(probe).color;
        probe.remove();
        return { mark: getComputedStyle(el, "::before").content, bg: cs.backgroundColor, w: r.width, h: r.height, outW: cs.outlineWidth, outS: cs.outlineStyle, outO: cs.outlineOffset, outC: cs.outlineColor, accent };
      });
    const on = await read(".lp-wf-in:checked + label");
    const off = await read(".lp-wf-in:not(:checked) + label");
    expect(on.mark, "選んだ札に ✓").toContain("✓");
    expect(off.mark, "選んでいない札に ✓ はない").not.toContain("✓");
    expect(on.bg, "選んだ札は塗る").not.toBe(off.bg);
    expect(on.h).toBeGreaterThanOrEqual(44);
    expect(on.w).toBeGreaterThanOrEqual(44);
    expect(off.h).toBeGreaterThanOrEqual(44);
    expect(off.w).toBeGreaterThanOrEqual(44);
    expect(on.outW).toBe("3px");
    expect(on.outS).toBe("solid");
    expect(on.outO).toBe("2px");
    expect(on.outC).toBe(on.accent);
    // 札は、横幅いっぱいを使う(スマホ)・1 つの札で幅が足りなくても切れない
    const sc = await w.locator(".lp-wf-chips").first().evaluate((el) => ({ sw: el.scrollWidth, cw: el.clientWidth }));
    expect(sc.sw, "札が箱からはみ出して切れない(はみ出すときは横にスクロール)").toBeGreaterThan(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  });

  test("絞り込んでも、列の幅は変わらない(グリッド・3 列)", async ({ page }) => {
    await open(page);
    const w = works(page, "grid");
    const width = () => w.locator(".lp-ind-work:visible").first().evaluate((el) => Math.round(el.getBoundingClientRect().width));
    const before = await width();
    await chip(w, "店舗").click(); // 3 件 → 3 列のまま
    expect(await width()).toBe(before);
    await chip(w, "内装").click(); // 5 件
    expect(await width()).toBe(before);
  });

  test("札の見出し: 軸の名前のグループ(読み上げ)・「事例を絞り込む」の見出しは見えない読み上げ専用", async ({ page }) => {
    await open(page);
    const w = works(page, "grid");
    await expect(w.getByRole("group", { name: "業種" })).toHaveCount(1);
    await expect(w.getByRole("group", { name: "種類" })).toHaveCount(1);
    await expect(w.getByRole("radio", { name: "住宅" })).toHaveCount(1);
    await expect(w.getByRole("radio", { name: "すべて" })).toBeChecked();
    expect(await w.locator("legend").evaluate((el) => el.getBoundingClientRect().width)).toBeLessThanOrEqual(1);
  });
});

test.describe(":has() が使えないブラウザ", () => {
  test("規則: @supports not selector(:has(*)) で、札とボタンを隠す", async ({ page }) => {
    await open(page);
    const rule = await page.evaluate(() => {
      const hit: string[] = [];
      const walk = (rules: CSSRuleList) => {
        for (const r of rules) {
          if (r instanceof CSSSupportsRule && /not\s*selector\(:has\(\*\)\)/.test(r.conditionText)) hit.push([...r.cssRules].map((x) => x.cssText).join(" "));
          else if ("cssRules" in r) walk((r as CSSGroupingRule).cssRules);
        }
      };
      for (const sh of document.styleSheets) {
        try {
          walk(sh.cssRules);
        } catch {
          /* 別のオリジンのシート(ここでは無い) */
        }
      }
      return hit.join(" ");
    });
    expect(rule).toContain(".lp-wf");
    expect(rule).toContain(".lp-wf-more");
    expect(rule).toContain("display: none");
  });

  test("再現: :has() の規則をはずし、使えないときの規則を効かせる → 札もボタンも出ず、全部の事例が見える", async ({ page }) => {
    await open(page);
    // :has() が使えないブラウザは、:has() を含む規則を読み捨てる。それと同じ状態にする(規則を消して、@supports not の中身を、いつも効かせる)
    await page.evaluate(() => {
      const unwrap: string[] = [];
      const clean = (list: CSSRuleList, parent: CSSStyleSheet | CSSGroupingRule) => {
        for (let i = list.length - 1; i >= 0; i--) {
          const r = list[i];
          if (r instanceof CSSSupportsRule && /not\s*selector\(:has\(\*\)\)/.test(r.conditionText)) {
            unwrap.push([...r.cssRules].map((x) => x.cssText).join(" "));
            continue;
          }
          if (r instanceof CSSStyleRule && r.selectorText.includes(":has(")) parent.deleteRule(i);
          else if ("cssRules" in r) clean((r as CSSGroupingRule).cssRules, r as CSSGroupingRule);
        }
      };
      for (const sh of document.styleSheets) clean(sh.cssRules, sh);
      const st = document.createElement("style");
      st.textContent = unwrap.join("\n");
      document.head.append(st);
    });
    for (const v of VARIANTS) {
      const w = works(page, v);
      await expect(w.locator(".lp-wf:visible")).toHaveCount(0);
      await expect(w.locator(".lp-wf-more:visible")).toHaveCount(0);
      await expect(shown(w)).toHaveText(titles);
    }
    const shots = process.env.INDUSTRY_SHOTS;
    if (shots) {
      mkdirSync(shots, { recursive: true });
      await page.addStyleTag({ content: ".sticky,[data-lp-root] header{position:static !important}" });
      await works(page, "grid").screenshot({ path: join(shots, "has-unsupported-simulated.png") });
    }
  });
});

test.describe("少ない事例・札がない・題名だけ・写真なし", () => {
  test("1 件(題名だけ)・札がない(最初の 6 件とボタン)・写真なし 3 件", async ({ page }) => {
    await resetPage("styleAll");
    const bare = { title: "題名だけの事例", tagA: "", tagB: "", spec: ["", "", "", ""], image: null, imageBefore: null, no: "" };
    await install(
      "styleAll",
      [
        sec("hero", "h", "center"),
        worksSec("grid", 1, "one", { heading: "T-works-one", items: [bare] }),
        worksSec("grid", 8, "notag", { heading: "T-works-notag", items: Array.from({ length: 8 }, (_, i) => workItem(i, { photo: true, tags: false })) }),
        worksSec("grid", 3, "nophoto", { heading: "T-works-nophoto", items: Array.from({ length: 3 }, (_, i) => workItem(i)) }),
      ],
      THEME("natural"),
    );
    await open(page);
    const one = works(page, "one");
    await expect(one.locator(".lp-wf")).toHaveCount(0);
    await expect(one.locator("dl.lp-ind-wspec")).toHaveCount(0);
    await expect(one.locator(".lp-ind-tags")).toHaveCount(0);
    await expect(one.locator(".lp-ind-work")).toHaveCount(1);
    expect(await one.locator(".lp-ind-wlist").getAttribute("data-solo")).toBe("");
    const notag = works(page, "notag");
    await expect(notag.locator(".lp-wf")).toHaveCount(0);
    // 分類が無くても、最初の件数(グリッド 6)と「ほかの事例も見る」は効く(仕様 2.4。札を出すかどうかとは別)
    await expect(notag.locator("label.lp-wf-more")).toHaveCount(1);
    await expect(notag.locator(".lp-ind-work:visible")).toHaveCount(6);
    const nophoto = works(page, "nophoto");
    await expect(nophoto.locator(".lp-wf")).toHaveCount(0); // 3 件(5 件未満)は札なし
    await expect(nophoto.locator(".lp-ind-wface-in")).toHaveCount(3);
    const strip = await nophoto.locator(".lp-ind-face-strip").count();
    expect(strip, "どの事例にも写真がないときは、低い帯").toBe(3);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    const shots = process.env.INDUSTRY_SHOTS;
    if (shots) {
      mkdirSync(shots, { recursive: true });
      await page.addStyleTag({ content: ".sticky,[data-lp-root] header{position:static !important}" });
      await page.locator("[data-lp-root] section.lp-ind-works").evaluateAll((els) => {
        for (const e of els as HTMLElement[]) e.style.paddingBlock = "24px";
      });
      for (const [name, loc] of [["works-one-title-only", one], ["works-no-photo", nophoto]] as const) await loc.screenshot({ path: join(shots, `${name}.png`) });
    }
  });

  test("絞り込みの前後の画像(INDUSTRY_SHOTS を渡したときだけ書き出す)", async ({ page }) => {
    const shots = process.env.INDUSTRY_SHOTS;
    test.skip(!shots, "確認用の画像は INDUSTRY_SHOTS があるときだけ");
    await resetPage("styleAll");
    await install("styleAll", [sec("hero", "h", "center"), worksSec("grid", N, "w-grid", { items })], THEME("natural"));
    await open(page);
    await page.addStyleTag({ content: ".sticky,[data-lp-root] header{position:static !important}" });
    mkdirSync(shots!, { recursive: true });
    const w = works(page, "grid");
    await w.screenshot({ path: join(shots!, "filter-before.png") });
    await chip(w, "店舗").click();
    await w.screenshot({ path: join(shots!, "filter-after.png") });
  });
});
