// 実ブラウザのテストの共通部品: 外へ通信しない・ページの初期化・編集画面の欄の取り方
import { readFileSync } from "node:fs";
import { createClient } from "@libsql/client";
import { expect, type Locator, type Page, test as base } from "@playwright/test";
import ts from "typescript";
import { PAGE_ID, type PageKind, pageDoc } from "./docs";

// 欄の中身(DOM)の読み方は、アプリと同じもの(src/lp/editor/dom-text.ts)を、そのままブラウザに入れて使う。
// innerText で読むと、貼り付けで出来る <div> の形("1<div>2</div><div><br></div>")で改行の数がずれる
const DOM_TEXT = ts.transpileModule(readFileSync("src/lp/editor/dom-text.ts", "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2019 } }).outputText;
const INIT = `(() => { const exports = {}; ${DOM_TEXT}\nwindow.__lpDom = exports; })();`;
declare global {
  interface Window {
    __lpDom: { domText(el: Node): string; domPosition(el: Node, n: number): { node: Node; offset: number } };
  }
}

/** localhost 以外へのリクエスト(外へ出る通信)。あれば、テストは失敗にする */
const isLocal = (url: string) => /^(https?|ws):\/\/(127\.0\.0\.1|localhost|[a-z0-9-]+(\.[a-z0-9-]+)*\.localhost)(:\d+)?\//.test(url) || /^(data|blob|about):/.test(url);

export const test = base.extend<{ blocked: string[] }>({
  context: async ({ context }, use) => {
    await context.addInitScript({ content: INIT });
    await use(context);
  },
  page: async ({ page }, use) => {
    // ファイル選択の受け取りは、ページを作った直後から有効にしておく。page.waitForEvent("filechooser") は、呼んだ時点から、ブラウザへ「選択画面を横取りする」設定を非同期に送る。
    // その設定と、直後に押す Enter・クリックは別の経路でページへ届くので、ページが忙しい(CI など)と、押しが先に着いて選択画面が横取りされず、イベントが来ない。
    // (アプリは input.click() を呼べている。CPU を 4 倍・10 倍に絞ると、設定を待たない形は 15 回中 8・12 回落ち、先に有効にしておく形は 30 回とも通った)
    page.on("filechooser", () => {});
    // 手元で、CI のような遅い状態を作る: BROWSER_TEST_CPU_THROTTLE=4(CPU を 4 倍遅くする)
    const rate = Number(process.env.BROWSER_TEST_CPU_THROTTLE ?? 1);
    if (rate > 1) await (await page.context().newCDPSession(page)).send("Emulation.setCPUThrottlingRate", { rate });
    await use(page);
  },
  blocked: [
    async ({ context }, use) => {
      const blocked: string[] = [];
      await context.route("**/*", (route) => {
        const url = route.request().url();
        if (isLocal(url)) return route.continue();
        blocked.push(url);
        return route.abort();
      });
      await use(blocked);
      expect(blocked, "外へ出る通信が試みられました").toEqual([]);
    },
    { auto: true },
  ],
});
export { expect };

/** 使い捨ての DB を開く(アプリが書いている最中でも、少し待って読む・書く) */
export async function openDb() {
  const c = createClient({ url: `file:${process.env.BROWSER_TEST_DB}` });
  await c.execute("PRAGMA busy_timeout = 8000");
  return c;
}

/** ページの下書き・公開版を、初期の内容に戻す(テストの前に呼ぶ) */
export async function resetPage(kind: PageKind) {
  const c = await openDb();
  await c.execute({ sql: "update lp_pages set draft = ?, published = null, published_at = null where id = ?", args: [JSON.stringify(pageDoc(kind)), PAGE_ID[kind]] });
  await c.execute({ sql: "delete from lp_page_versions where page_id = ?", args: [PAGE_ID[kind]] });
  c.close();
}

/** ページの 1 行と、その版の履歴(lp_page_versions)の、そのままの控え。テストの終わりに、始める前の状態へ戻すのに使う */
export type PageSnapshot = { row: Record<string, unknown>; versions: Record<string, unknown>[] };
const toObject = (columns: string[], row: Record<string, unknown>) => Object.fromEntries(columns.map((k) => [k, row[k] ?? null]));

/** 下書き・公開版・公開日時・ホームの印・版の履歴など、ページの全部の列をそのまま控える */
export async function snapshotPage(kind: PageKind): Promise<PageSnapshot> {
  const c = await openDb();
  try {
    const page = await c.execute({ sql: "select * from lp_pages where id = ?", args: [PAGE_ID[kind]] });
    const versions = await c.execute({ sql: "select * from lp_page_versions where page_id = ? order by id", args: [PAGE_ID[kind]] });
    return { row: toObject(page.columns, page.rows[0] as unknown as Record<string, unknown>), versions: versions.rows.map((r) => toObject(versions.columns, r as unknown as Record<string, unknown>)) };
  } finally {
    c.close();
  }
}

/** snapshotPage で控えたとおりに戻す(ページの行は上書き、版の履歴は消して入れ直す) */
export async function restorePage(kind: PageKind, snap: PageSnapshot) {
  const c = await openDb();
  try {
    const cols = Object.keys(snap.row).filter((k) => k !== "id");
    await c.execute({ sql: `update lp_pages set ${cols.map((k) => `${k} = ?`).join(", ")} where id = ?`, args: [...cols.map((k) => snap.row[k] as never), PAGE_ID[kind]] });
    await c.execute({ sql: "delete from lp_page_versions where page_id = ?", args: [PAGE_ID[kind]] });
    for (const v of snap.versions) {
      const vc = Object.keys(v);
      await c.execute({ sql: `insert into lp_page_versions (${vc.join(", ")}) values (${vc.map(() => "?").join(", ")})`, args: vc.map((k) => v[k] as never) });
    }
  } finally {
    c.close();
  }
}

/** 保存されている下書きの、セクションの内容(props) */
export async function savedProps(kind: PageKind, sectionId: string): Promise<Record<string, unknown>> {
  const c = await openDb();
  const r = await c.execute({ sql: "select draft from lp_pages where id = ?", args: [PAGE_ID[kind]] });
  c.close();
  const doc = JSON.parse(String(r.rows[0].draft)) as { sections: { id: string; props: Record<string, unknown> }[] };
  return doc.sections.find((s) => s.id === sectionId)!.props;
}

/** 編集画面を開く(欄が出るまで待つ) */
export async function openEditor(page: Page, kind: PageKind) {
  await page.goto(`/admin/lp-editor/${PAGE_ID[kind]}`);
  await expect(page.locator("[data-lp-canvas]")).toBeVisible();
  await expect(page.locator('[contenteditable="plaintext-only"]').first()).toBeVisible();
}

/** 画面上の欄(contentEditable)を、ラベル(空のときの案内)で取る。同じ名前が複数あるときは、セクションの ID の順(nth) */
export const field = (page: Page, label: string | RegExp, nth = 0): Locator => page.getByRole("textbox", { name: label }).nth(nth);

/** 欄の中の「打った文字」(アプリと同じ読み方。補助の末尾の改行は除く) */
export async function typed(loc: Locator): Promise<string> {
  return loc.evaluate((el) => {
    const t = window.__lpDom.domText(el);
    return t.endsWith("\n") ? t.slice(0, -1) : t;
  });
}

/** 欄の中で、打った文字の start〜end 文字目を選ぶ(カーソルだけなら end を省く)。欄にフォーカスも入れる */
export async function select(loc: Locator, start: number, end = start) {
  await loc.focus();
  await loc.evaluate(
    (el, [s, e]) => {
      const a = window.__lpDom.domPosition(el, s);
      const b = window.__lpDom.domPosition(el, e);
      const r = document.createRange();
      r.setStart(a.node, a.offset);
      r.setEnd(b.node, b.offset);
      const sel = window.getSelection()!;
      sel.removeAllRanges();
      sel.addRange(r);
    },
    [start, end] as [number, number],
  );
}

/** いまの選択範囲(打った文字の位置)。欄の中に無ければ null */
export async function selection(loc: Locator): Promise<{ start: number; end: number } | null> {
  return loc.evaluate((el) => {
    const sel = window.getSelection();
    if (!sel || !sel.rangeCount || !el.contains(sel.anchorNode) || !el.contains(sel.focusNode)) return null;
    const off = (n: Node, o: number) => {
      const r = document.createRange();
      r.selectNodeContents(el);
      r.setEnd(n, o);
      const probe = document.createElement("div");
      probe.appendChild(r.cloneContents());
      return window.__lpDom.domText(probe).length;
    };
    const a = off(sel.anchorNode!, sel.anchorOffset);
    const f = off(sel.focusNode!, sel.focusOffset);
    return { start: Math.min(a, f), end: Math.max(a, f) };
  });
}

/** 自動保存が終わるまで待つ(保存済みの表示になるまで) */
export async function waitSaved(page: Page) {
  await expect(page.getByText("下書きに保存済み")).toBeVisible({ timeout: 15_000 });
}

/** 下書きの、あるセクションの項目を書き換える(画面を通さずに、保存済みの値を作る) */
export async function setSavedProp(kind: PageKind, sectionId: string, key: string, value: unknown) {
  const c = await openDb();
  const r = await c.execute({ sql: "select draft from lp_pages where id = ?", args: [PAGE_ID[kind]] });
  const doc = JSON.parse(String(r.rows[0].draft)) as { sections: { id: string; props: Record<string, unknown> }[] };
  doc.sections.find((s) => s.id === sectionId)!.props[key] = value;
  await c.execute({ sql: "update lp_pages set draft = ? where id = ?", args: [JSON.stringify(doc), PAGE_ID[kind]] });
  c.close();
}

/** 下書きを、そのまま公開する(公開ページの表示を確かめるため。画面の公開ボタンと同じく、公開版 = 下書き) */
export async function publishDirect(kind: PageKind) {
  const c = await openDb();
  await c.execute({ sql: "update lp_pages set published = draft, published_at = ? where id = ?", args: [new Date().toISOString(), PAGE_ID[kind]] });
  c.close();
}
