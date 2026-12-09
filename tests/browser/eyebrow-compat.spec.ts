// 英字の小見出し(eyebrow)を必須の文字列にした互換(P6b)を、本物のブラウザで確かめる:
//  ・main で作った保存値(eyebrow が無い)のページを開いただけでは、「編集中」(未保存)にならず、保存も走らない
//  ・開いて何も変えずに公開しても、公開ページの HTML は同じ(公開前に main の保存値のまま公開されていた HTML と、1 バイトも変わらない)
import { LP_SECTION_TYPES } from "@/lp/core/doc";
import { expect, openDb, openEditor, resetPage, test } from "./fixtures";
import { PAGE_ID, PAGE_SLUG } from "./docs";
import { install, sec } from "./rhythm-docs";

/**
 * 取得の条件を固定する。Next は、通常のブラウザには、メタデータ(title・meta・link)が間に合うかどうかで、head に入れたり body の後ろへ流したりする
 * (遅い環境でだけ後者になり、同じ内容でも HTML の並びが変わる)。HTML を決まった形でしか受け取れない検索ロボット(html-limited bot。Twitterbot など)には、
 * 必ず head に入れて返す(node_modules/next/dist/docs の htmlLimitedBots)。そのロボットの名前で取れば、メタデータの置き場所は毎回同じになる。
 * 実測(同じページを、通常の UA と Twitterbot で別々の URL 名で取り、転送用の script を除いて比べた): 本文の要素と head の要素の集合は同じ。違いは、
 *  ・メタデータの境界の空コメント <!--$--><!--/$-->(通常の UA にだけある。手元の速い環境ではこれだけだった)
 *  ・メタデータが間に合わず後ろへ流れたとき(通常の UA だけで起こる)の、next-size-adjust の meta と、title・meta・link の並び順(Code reviewer の実測)
 * 要素の集合は変わらず、並びと境界のコメントだけが違う。このテストが比べるのは、同じ UA で取った HTML どうし。
 */
const HTML_LIMITED_BOT = { "user-agent": "Twitterbot/1.0" };

const FLIGHT_PUSH = "self.__next_f.push(";
/** script の中身が、転送用の push 1 つだけ(self.__next_f.push(JSON の配列))か。ほかの処理・2 つ目の push・末尾の ; が付いたものは、違う */
const isFlightPush = (js: string) => {
  if (!js.startsWith(FLIGHT_PUSH) || !js.endsWith(")")) return false;
  try {
    return Array.isArray(JSON.parse(js.slice(FLIGHT_PUSH.length, -1)));
  } catch {
    return false;
  }
};
/**
 * Next の転送用の script(self.__next_f.push([...]))だけを除く。これは、ページの値を hydration に渡す内部の記録で、Next が流すタイミング
 * (メタデータが間に合うかどうか = IconMark の参照行が付くかなど。遅い環境で出る)で、内容が同じでも並びが変わる。表示される要素ではない。
 * script を最初の終了タグまで 1 つずつ切り出し(終了タグを越えない = 間にある本物の要素は除かれない)、中身が push 1 つだけのものに限って除く。
 * title・meta・link・本文・属性・ほかの script(push のあとに別の処理が続くものを含む)は除かない。
 */
export const withoutFlight = (html: string) => html.replace(/<script>([\s\S]*?)<\/script>/g, (all, js: string) => (isFlightPush(js) ? "" : all));
/** 2 つの HTML(head と body の要素)を 1 回で比べる。同じなら "同じ"、違えば最初に違う場所の前後 */
export function diffHtml(a: string, b: string): string {
  const x = withoutFlight(a);
  const y = withoutFlight(b);
  if (x === y) return "同じ";
  const at = [...x].findIndex((ch, i) => ch !== y[i]);
  const i = at === -1 ? Math.min(x.length, y.length) : at;
  return `違う: ${i} 文字目 前=${y.slice(Math.max(0, i - 100), i + 260)} 後=${x.slice(Math.max(0, i - 100), i + 260)}`;
}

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
        const res = await request.get(`/${slug}`, { headers: HTML_LIMITED_BOT });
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
      // 公開した版(画面から公開したあとの HTML)と、main の保存値(eyebrow なし)をそのまま公開版にした場合の HTML(同じ共通設定のもとで取る)を、1 回ずつ取って 1 回で比べる
      // (取り直し・待ちは足さない。比べるのは「表示される HTML」= head と body の要素。Next が流すタイミングで変わる転送用の script だけを、比べる前に除く = withoutFlight)
      const set = async (json: string) => c.execute({ sql: "update lp_pages set published = ?, published_at = ? where id = ?", args: [json, new Date().toISOString(), PAGE_ID.style] });
      await set(publishedAfter);
      const after = await html("compat-after-b");
      await set(savedBefore);
      await html("compat-before-a");
      const before = await html("compat-before-b");
      expect(before).toContain('data-lp-style="natural"');
      expect(diffHtml(after, before), "公開ページの HTML(head と body の要素)は、main の保存値のまま公開されていたものと、1 バイトも同じ").toBe("同じ");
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

// 比べる関数の検査(ブラウザは使わない): 転送用の script の違いだけは同じと見て、1 回だけの本物の要素の差でも必ず「違う」にする
// (Code reviewer の変異: 最初の応答にだけ p 要素を足すと、取り直して一致を待つ書き方は、これを見逃した)
test.describe("公開 HTML の比べ方(diffHtml)", () => {
  const page = (flight: string, body = "<main><h1>見出し</h1></main>", head = '<title>t</title><meta name="description" content="d"/>') =>
    `<!DOCTYPE html><html lang="ja"><head>${head}</head><body>${body}<script>self.__next_f.push([1,"${flight}"])</script><script>self.__next_f.push([1,"22:I[27201,[\\"$2\\"],\\"IconMark\\"]\\n"])</script></body></html>`;
  test("転送用の script の違いだけなら、同じ", () => {
    expect(diffHtml(page("a"), page("b"))).toBe("同じ");
    expect(diffHtml(page("a"), page("a").replace(/<script>self\.__next_f\.push\(\[1,"22:[^<]*<\/script>/, ""))).toBe("同じ");
  });
  test("1 回だけの本物の要素の差(p 要素・title・meta・属性・ほかの script)は、必ず違う", () => {
    const base = page("a");
    for (const [name, mutated] of [
      ["p 要素", page("a", "<main><h1>見出し</h1><p>x</p></main>")],
      ["本文の字", page("a", "<main><h1>見出U</h1></main>")],
      ["title", page("a", undefined, '<title>u</title><meta name="description" content="d"/>')],
      ["meta", page("a", undefined, '<title>t</title><meta name="description" content="e"/>')],
      ["title が body へ移る", page("a", "<main><h1>見出し</h1></main><title>t</title>", '<meta name="description" content="d"/>')],
      ["属性", page("a", '<main class="x"><h1>見出し</h1></main>')],
      ["ほかの script", base.replace("</body>", "<script>window.x=1</script></body>")],
    ] as const) {
      expect(diffHtml(base, mutated), `${name}(後ろだけ)`).not.toBe("同じ");
      expect(diffHtml(mutated, base), `${name}(前だけ)`).not.toBe("同じ");
    }
  });
  // 転送用の script を除くとき、終了タグを越えて本文まで除いてはいけない(Code reviewer の再現: 最初の push の末尾に ; があり、間に本物の p 要素がある)
  const flights = (first: string, between: string, second = '[1,"b"]') => `<!DOCTYPE html><html lang="ja"><head><title>t</title></head><body><main><h1>見出し</h1></main><script>${first}</script>${between}<script>self.__next_f.push(${second})</script></body></html>`;
  const both = (a: string, b: string, why: string) => {
    expect(diffHtml(a, b), `${why}(後ろだけ)`).not.toBe("同じ");
    expect(diffHtml(b, a), `${why}(前だけ)`).not.toBe("同じ");
  };
  test("除くのは、script 1 つの中だけ。終了タグを越えて、間の本物の要素まで除かない", () => {
    const html = flights('self.__next_f.push([1,"a"])', "<p>x</p>");
    expect(withoutFlight(html)).toContain("<p>x</p>");
    expect(withoutFlight(html)).not.toContain("__next_f");
    // 末尾に ; がある push(転送用の形ではない)は除かない。間の p も、後ろの push の除去に巻き込まれない
    const semi = flights('self.__next_f.push([1,"a"]);', "<p>x</p>");
    expect(withoutFlight(semi)).toContain("<p>x</p>");
    expect(withoutFlight(semi)).toContain('self.__next_f.push([1,"a"]);');
  });
  test("最初の push の末尾に ; があり、間に p 要素の差があるものは、違う", () => {
    both(flights('self.__next_f.push([1,"a"]);', "<p>x</p>"), flights('self.__next_f.push([1,"a"]);', ""), "; と p 要素の差");
    both(flights('self.__next_f.push([1,"a"]);', "<p>x</p>"), flights('self.__next_f.push([1,"a"])', ""), "; の有無と p 要素の差");
    both(flights('self.__next_f.push([1,"a"])', "<p>x</p>"), flights('self.__next_f.push([1,"a"])', "<p>y</p>"), "p 要素の字の差");
  });
  test("push のあとに別の処理が続く script の差は、違う(転送用の push だけの script とは別物)", () => {
    both(flights('self.__next_f.push([1,"a"]);window.x=1', ""), flights('self.__next_f.push([1,"a"]);window.x=2', ""), "続く処理の差");
    both(flights('self.__next_f.push([1,"a"]);window.x=1', ""), flights('self.__next_f.push([1,"a"])', ""), "続く処理の有無");
    both(flights('window.x=1;self.__next_f.push([1,"a"])', ""), flights('self.__next_f.push([1,"a"])', ""), "前に別の処理がある");
    both(flights('self.__next_f.push([1,"a"]);self.__next_f.push([1,"c"])', ""), flights('self.__next_f.push([1,"a"])', ""), "2 つの push が 1 つの script に入っている");
  });
});
