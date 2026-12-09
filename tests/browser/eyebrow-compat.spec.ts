// 英字の小見出し(eyebrow)を必須の文字列にした互換(P6b)を、本物のブラウザで確かめる:
//  ・main で作った保存値(eyebrow が無い)のページを開いただけでは、「編集中」(未保存)にならず、保存も走らない
//  ・開いて何も変えずに公開しても、公開ページの HTML は同じ(公開前に main の保存値のまま公開されていた HTML と、1 バイトも変わらない)
import { LP_SECTION_TYPES } from "@/lp/core/doc";
import { expect, openDb, openEditor, resetPage, test } from "./fixtures";
import { PAGE_ID, PAGE_SLUG } from "./docs";
import { install, sec } from "./rhythm-docs";

const TYPES_WITH_EYEBROW_ADDED = ["concept", "reasons", "faq", "access", "gallery", "map", "voices"] as const;

test.describe("main で作った保存値(eyebrow なし)", () => {
  test("開いただけでは未保存にならない。何も変えずに公開しても、公開ページの HTML は変わらない", async ({ page, request }) => {
    test.setTimeout(120_000);
    await resetPage("style");
    // 「◯」・見本の指紋を持たない文章 = 公開前の確認(サンプルのまま)が出ない内容。eyebrow を持たない(main の保存値の形)
    const raw = TYPES_WITH_EYEBROW_ADDED.map((type, i) => sec(type, `m${i}`, null));
    for (const s of raw) {
      const p = s.props as Record<string, unknown>;
      const cleaned = JSON.stringify(p, (_k, v) => (typeof v === "string" ? v.replaceAll("◯", "○") : v));
      s.props = JSON.parse(cleaned);
      delete p.eyebrow;
      delete (s.props as Record<string, unknown>).eyebrow;
    }
    for (const t of TYPES_WITH_EYEBROW_ADDED) expect(LP_SECTION_TYPES).toContain(t);
    await install("style", raw, { style: "natural", color: { kind: "style" }, density: "normal", font: "sans" });
    const c = await openDb();
    // 最初の公開は、共通のヘッダー・ナビ(設定 lp-site)を自動で作ることがある。ほかのテストへ残さないよう、元に戻す
    const siteBefore = (await c.execute("select value from settings where key = 'lp-site'")).rows[0]?.value ?? null;
    try {
      const savedBefore = String((await c.execute({ sql: "select draft from lp_pages where id = ?", args: [PAGE_ID.style] })).rows[0].draft);
      expect(savedBefore, "main の保存値には eyebrow が無い").not.toContain('"eyebrow"');
      // main の保存値のまま公開されていた、公開ページの HTML(キャッシュに当たらない URL 名で取る)
      const html = async (slug: string) => {
        await c.execute({ sql: "update lp_pages set slug = ? where id = ?", args: [slug, PAGE_ID.style] });
        const res = await request.get(`/${slug}`);
        expect(res.status(), slug).toBe(200);
        // (公開ページは 60 秒キャッシュされるので、URL 名を変えて取る。URL 名そのものが HTML(Next の受け渡しの値)に入るので、同じ字にそろえて比べる)
        return (await res.text()).replaceAll(slug, "SLUG");
      };
      // 開く: 「編集中」にならない・自動保存が走らない(下書きの保存値が 1 文字も変わらない)
      await openEditor(page, "style");
      await expect(page.getByText("下書きに保存済み")).toBeVisible();
      await expect(page.getByText("編集中…")).toHaveCount(0);
      expect(String((await c.execute({ sql: "select draft from lp_pages where id = ?", args: [PAGE_ID.style] })).rows[0].draft), "開いただけでは、保存値は変わらない").toBe(savedBefore);
      // 何も変えずに、画面から公開する(最初の公開は、共通のヘッダー・ナビを自動で作ることがある。その影響が入らないよう、公開のあとで比べる)
      await page.getByRole("button", { name: "公開する" }).first().click();
      const publishedJson = async () => (await c.execute({ sql: "select published from lp_pages where id = ?", args: [PAGE_ID.style] })).rows[0].published;
      await expect.poll(async () => (await publishedJson()) !== null, { message: "公開できた" }).toBe(true);
      const published = JSON.parse(String(await publishedJson())) as { sections: { type: string; props: Record<string, unknown> }[] };
      for (const s of published.sections) if ((TYPES_WITH_EYEBROW_ADDED as readonly string[]).includes(s.type)) expect(s.props.eyebrow ?? "", `${s.type}: 公開された値の eyebrow は空`).toBe("");
      // 最初の公開は共通のヘッダー・ナビを作り、公開ページに反映されるのは次の取り直しから(ページの外側の違い)。1 回目は捨て、2 回目を比べる
      await html("compat-after-1");
      const publishedAfter = String(await publishedJson());
      let n = 0;
      let diff = "";
      // Next は、メタデータ(アイコンの指定など)が間に合うかどうかで、HTML の流し方(<head> の受け渡しの行 = IconMark の参照)を変えることがある(遅い環境で出る。ページの内容とは関係ない)。
      // だから 1 回の取得で決めず、取り直して(URL 名を変えるので、毎回作り直す)、同じになるまで待つ。本当に内容が違うときは、何回取っても違うので、失敗する
      await expect
        .poll(
          async () => {
            n += 1;
            const set = async (json: string) => c.execute({ sql: "update lp_pages set published = ?, published_at = ? where id = ?", args: [json, new Date().toISOString(), PAGE_ID.style] });
            // 公開した版(画面から公開したあとの HTML)
            await set(publishedAfter);
            const after = await html(`compat-after-${n}-b`);
            // main の保存値(eyebrow なし)をそのまま公開版にした場合の HTML(同じ共通設定のもとで取る)
            await set(savedBefore);
            await html(`compat-before-${n}-a`);
            const before = await html(`compat-before-${n}-b`);
            expect(before).toContain('data-lp-style="natural"');
            // (違う場合は、最初に違う場所の前後を出す)
            const at = [...after].findIndex((ch, i) => ch !== before[i]);
            diff = at === -1 && after.length === before.length ? "同じ" : `違う: ${at} 文字目 前=${before.slice(Math.max(0, at - 100), at + 260)} 後=${after.slice(Math.max(0, at - 100), at + 260)}`;
            return diff;
          },
          { message: "公開ページの HTML は、main の保存値のまま公開されていたものと、1 バイトも同じ(取り直しても違う = 内容の違い)", timeout: 60_000, intervals: [0] },
        )
        .toBe("同じ");
    } finally {
      const c2 = await openDb();
      if (siteBefore === null) await c2.execute("delete from settings where key = 'lp-site'");
      else await c2.execute({ sql: "update settings set value = ? where key = 'lp-site'", args: [String(siteBefore)] });
      await c2.execute({ sql: "update lp_pages set slug = ? where id = ?", args: [PAGE_SLUG.style, PAGE_ID.style] }); // URL 名も元に戻す
      c2.close();
      c.close();
      await resetPage("style");
    }
  });
});
