// LP の一覧に 0 件のときの入口カード(P11a)。0 件の一覧は、ほかのテストが作ったページが共有の DB に残るため、ブラウザでは作れない。
// 表示だけの部品なので、ここで HTML にして確かめる
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { EmptyEntry } from "../empty-entry";

const html = (canEdit: boolean, ai = false) => renderToStaticMarkup(createElement(EmptyEntry, { canEdit, ai }));

describe("EmptyEntry(ページが 0 件のとき)", () => {
  it("編集できる人: 見出し・説明と、かんたん開設(主)・見本から作る(従)の 2 つのリンク", () => {
    const h = html(true);
    expect(h).toContain("はじめてのページ");
    expect(h).toContain("まだページがありません。お店の材料から、下書きを作りましょう。");
    expect(h).toContain("お店の種類と雰囲気を選ぶと、見本の文と店舗情報が入った下書きができます。見本の文は、お店の内容に書き換えてから公開します。");
    expect(h).toMatch(/<a (?=[^>]*href="\/admin\/lp\/setup")(?=[^>]*class="btn-primary)[^>]*>かんたん開設で作る<\/a>/);
    expect(h).toMatch(/<a (?=[^>]*href="\/admin\/lp\/new")(?=[^>]*class="btn-secondary)[^>]*>見本から作る<\/a>/);
    expect(h).not.toContain("ページを作る権限がありません");
    // 主のボタンは 44px(h-11)
    expect(h).toContain("h-11!");
  });
  it("AI が使えるとき(P11b): 説明が、材料を渡す案内になる(主なボタンは同じ)", () => {
    const h = html(true, true);
    expect(h).toContain("お店の種類と雰囲気を選び、紹介文や写真を渡すと、公開できる形の下書きができます。書かれていないこと(数字・住所・電話など)は作らず、空のまま残します。");
    expect(h).not.toContain("見本の文と店舗情報が入った下書きができます");
    expect(h).toContain("かんたん開設で作る");
    expect(html(true, false)).toContain("見本の文と店舗情報が入った下書きができます");
  });
  it("編集できない人: リンクは出さず、権限の案内だけ", () => {
    const h = html(false);
    expect(h).toContain("ページを作る権限がありません");
    expect(h).not.toContain("/admin/lp/setup");
    expect(h).not.toContain("/admin/lp/new");
  });
});
