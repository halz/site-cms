// 事実の欄(factPaths。P11b のかんたん開設の AI が「材料にあるものだけ」入れる欄)を、空にしたときの確かめ:
//   - 保存と同じ正規化を通しても、空のまま残る(見本の文に戻らない)
//   - 公開ページに、空の枠・空の見出し・空の一覧が出ない(ラベルだけが残る、といったことが無い)
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { LP_SECTIONS, newSection, normalizeLpDoc, type LpSection, type LpSectionType } from "@/lp/core/doc";
import { FULL_DATA } from "@/lp/core/__tests__/fixtures";
import { factLeaves } from "@/lp/core/setup-ai";
import { plainText } from "@/lp/ui/section-kit";
import { LpSectionView } from "../views";
import { SECTION_DEFS } from "../defs";

const withFacts = Object.entries(SECTION_DEFS).filter(([, d]) => d.factPaths?.length) as [LpSectionType, (typeof SECTION_DEFS)[LpSectionType]][];

function setAt(cur: unknown, keys: string[], v: string): unknown {
  if (!keys.length) return v;
  const [k, ...rest] = keys;
  if (Array.isArray(cur)) return cur.map((x, i) => (i === Number(k) ? setAt(x, rest, v) : x));
  return { ...(cur as Record<string, unknown>), [k]: setAt((cur as Record<string, unknown>)[k], rest, v) };
}
const getAt = (props: unknown, path: string) => path.split(".").reduce<unknown>((x, k) => (x && typeof x === "object" ? (x as Record<string, unknown>)[k] : undefined), props);

function emptied(type: LpSectionType, variant: string): LpSection {
  const base = { ...newSection(type, "a1"), variant } as LpSection;
  let props: unknown = base.props;
  for (const p of factLeaves(base)) props = setAt(props, p.split("."), "");
  return normalizeLpDoc({ v: 1, sections: [{ ...base, props }] }).sections[0];
}

/** 空の枠を探すタグ(いまの正規表現と同じ一覧) */
const HOLLOW_TAGS = new Set(["p", "h1", "h2", "h3", "h4", "h5", "h6", "li", "dd", "dt", "dl", "ul", "ol", "th", "td", "tr"]);
/** 絵として見えるもの(中に入っていれば、空とは言わない) */
const MEDIA_TAGS = new Set(["img", "svg", "picture", "video", "iframe"]);
const VOID_TAGS = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"]);
/** 中を「タグ」として読まず、閉じタグまで飛ばすもの。script・style の中は生の文字、template の中は画面に出ない(外側の「見える中身」に数えない) */
const SKIP_TAGS = new Set(["style", "script", "template"]);
/** 見えない幅 0 の文字(U+200B〜U+200D・U+2060・U+FEFF)は、文字として数えない */
const INVISIBLE = /[\s\u200B-\u200D\u2060\uFEFF]/g;

/** script・style の中(開きタグの直後 from から): 最初の閉じタグまでが生の文字。閉じが無ければ、末尾 */
function skipRawText(html: string, tag: string, from: number): number {
  const re = new RegExp(`</${tag}(?=[\\s/>])[^>]*>`, "gi");
  re.lastIndex = from;
  return re.exec(html) ? re.lastIndex : html.length;
}
/** template の中(開きタグの直後 from から): コメント・属性の引用・script と style の生の文字を飛ばしながら、本物の template の開き・閉じだけを数える。閉じが無ければ、末尾 */
function skipTemplate(html: string, from: number): number {
  const re = /<!--[\s\S]*?-->|<(\/?)([a-zA-Z][a-zA-Z0-9-]*)((?:"[^"]*"|'[^']*'|[^>"'])*)>/g;
  re.lastIndex = from;
  let depth = 1;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    if (m[2] === undefined) continue; // コメント
    const tag = m[2].toLowerCase();
    if (m[1] === "/") {
      if (tag === "template" && --depth === 0) return re.lastIndex;
      continue;
    }
    if (m[3].trimEnd().endsWith("/")) continue;
    if (tag === "script" || tag === "style") re.lastIndex = skipRawText(html, tag, re.lastIndex);
    else if (tag === "template") depth++;
  }
  return html.length;
}

/**
 * 「中をたどっても、見える文字も、絵も無い」枠(上のタグの一覧)を、HTML の文字列から拾って、その HTML の切り出しを返す。
 * <p></p> のように、すぐ中が空のものだけでなく、<li><span></span></li> のように、空のタグだけが入っているものも拾う。
 * React が出す HTML(閉じ忘れ・属性の中の「>」が無い)を読む、小さな読み取り。新しい道具(DOM の読み取り)は足さない
 */
function hollowBoxes(html: string): string[] {
  const out: string[] = [];
  type Open = { tag: string; start: number; seen: boolean };
  const stack: Open[] = [];
  const seeContent = () => {
    for (const o of stack) o.seen = true;
  };
  const re = /<!--[\s\S]*?-->|<(\/?)([a-zA-Z][a-zA-Z0-9-]*)((?:"[^"]*"|'[^']*'|[^>"'])*)>|([^<]+)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    if (m[0].startsWith("<!--")) continue;
    if (m[4] !== undefined) {
      // 文字: 空白・改行・&nbsp;・幅 0 の文字だけなら、見える文字ではない
      if (m[4].replace(/&nbsp;|&#160;|&#xA0;|&#x200B;/gi, "").replace(INVISIBLE, "") !== "") seeContent();
      continue;
    }
    const closing = m[1] === "/";
    const tag = m[2].toLowerCase();
    if (!closing) {
      if (SKIP_TAGS.has(tag) && !m[3].trimEnd().endsWith("/")) {
        re.lastIndex = tag === "template" ? skipTemplate(html, re.lastIndex) : skipRawText(html, tag, re.lastIndex); // 中の文字・絵は、外側の中身に数えない
        continue;
      }
      if (MEDIA_TAGS.has(tag)) seeContent();
      if (VOID_TAGS.has(tag) || m[3].trimEnd().endsWith("/")) continue;
      stack.push({ tag, start: m.index, seen: MEDIA_TAGS.has(tag) });
      continue;
    }
    let i = stack.length - 1;
    while (i >= 0 && stack[i].tag !== tag) i--;
    if (i < 0) continue;
    const [open] = stack.splice(i);
    if (HOLLOW_TAGS.has(open.tag) && !open.seen) out.push(html.slice(open.start, m.index + m[0].length));
  }
  return out;
}

describe("空の枠を拾う小さな読み取り(hollowBoxes)", () => {
  it("<li><span></span></li> は拾う。絵(img)や文字が入っていれば拾わない", () => {
    expect(hollowBoxes("<li><span></span></li>")).toEqual(["<li><span></span></li>"]);
    expect(hollowBoxes('<li><img alt="" src="x"></li>')).toEqual([]);
    expect(hollowBoxes("<li><span>あ</span></li>")).toEqual([]);
  });
  it("すぐ中が空(<p></p>)・空白だけ・コメントだけ・何重にも入った空・空の一覧の入れ子も拾う。絵(svg・picture など)や、離れた所の文字が入っていれば拾わない", () => {
    expect(hollowBoxes("<p></p>")).toEqual(["<p></p>"]);
    expect(hollowBoxes("<p> \n <!-- --> </p>")).toEqual(["<p> \n <!-- --> </p>"]);
    expect(hollowBoxes("<ul><li><span><b></b></span></li></ul>")).toEqual(["<li><span><b></b></span></li>", "<ul><li><span><b></b></span></li></ul>"]);
    expect(hollowBoxes("<dl><dt>名</dt><dd></dd></dl>")).toEqual(["<dd></dd>"]);
    expect(hollowBoxes('<li><svg viewBox="0 0 1 1"><path d="M0 0"></path></svg></li>')).toEqual([]);
    expect(hollowBoxes("<li><picture><source srcset='a'><img src='b' alt=''></picture></li>")).toEqual([]);
    expect(hollowBoxes("<ul><li>a</li><li><span></span></li></ul>")).toEqual(["<li><span></span></li>"]);
    expect(hollowBoxes("<div><span></span></div>")).toEqual([]); // 探すタグ以外は拾わない
  });
  it("script・style の文字列の中の <img>、表示されない template の中の絵は、見える中身に数えない(空の枠として拾う)", () => {
    for (const html of [
      '<li><script>const x = "<img src=x>";</script></li>',
      '<li><style>.a::before{content:"<img>"}</style></li>',
      '<li><template><img src="x"/></template></li>',
      "<li><template><template><b>あ</b></template><img src='x'></template></li>",
    ]) expect(hollowBoxes(html), html).toEqual([html]);
    // 外にある中身は、これまでどおり数える(script・style・template のとなりに文字や絵があれば拾わない)
    expect(hollowBoxes('<li><script>1</script><img src="x"></li>')).toEqual([]);
    expect(hollowBoxes("<li><style>a{}</style>あ</li>")).toEqual([]);
    expect(hollowBoxes('<li><template><b></b></template><svg viewBox="0 0 1 1"></svg></li>')).toEqual([]);
  });
  it("template の中を読み飛ばすとき、script・style の文字、コメント、属性の値に書かれた <template>・</template> は、本物のタグとして数えない", () => {
    // 期待: その HTML 全体が 1 件だけ返る(template の中は見える中身ではない)
    for (const html of [
      '<li><template><script>const x="<template>";</script></template></li>',
      "<li><template><!-- <template> --></template></li>",
      '<li><template><span title="<template>"></span></template></li>',
      '<li><template><script>const x="</template>";</script><img src="x"></template></li>',
      '<li><template><style>a::before{content:"</template>"}</style>あ</template></li>',
      '<li><template><!-- </template> --><img src="x"></template></li>',
      '<li><template><span title="</template>">あ</span></template></li>',
    ]) expect(hollowBoxes(html), html).toEqual([html]);
    // 本物の template の外にある空の枠は、あとに続いても見落とさない
    expect(hollowBoxes('<li><template><script>"<template>"</script></template>あ</li><li><span></span></li>')).toEqual(["<li><span></span></li>"]);
    // template の外の script の文字は、見える文字ではないが、となりの文字は数える(いまも正しい。変えない)
    expect(hollowBoxes('<li><script>"<template>"</script>あ</li>')).toEqual([]);
  });
  it("読み飛ばしの意地悪な入力: 大文字・入れ子の template の中の script・自己閉じ・似た名前・閉じ忘れ(止まらず、末尾まで進む)", () => {
    for (const html of [
      '<LI><TEMPLATE><SCRIPT>"<TEMPLATE>"</SCRIPT></TEMPLATE></LI>',
      '<li><template><template><script>"</template>"</script></template><img src="x"></template></li>',
      "<li><template><template></template><span title='</template>'></span></template></li>",
    ]) expect(hollowBoxes(html), html).toEqual([html]);
    // <templatefoo> は template ではない。中の絵は見える
    expect(hollowBoxes('<li><templatefoo><img src="x"></templatefoo></li>')).toEqual([]);
    // <template/> は中を持たない。となりの文字は数える
    expect(hollowBoxes("<li><template/>あ</li>")).toEqual([]);
    expect(hollowBoxes("<li><template/></li>")).toEqual(["<li><template/></li>"]);
    // </scriptfoo> は script の閉じではない。本物の </script> まで生の文字
    expect(hollowBoxes('<li><script>"</scriptfoo><img src=x>"</script></li>')).toEqual(['<li><script>"</scriptfoo><img src=x>"</script></li>']);
    // 閉じ忘れ: 止まらず、末尾まで読み飛ばす(空の枠は返らない。壊れた HTML の立て直しはしない)
    expect(hollowBoxes("<li><template><span></span>")).toEqual([]);
    expect(hollowBoxes('<li><script>"<img src=x>"')).toEqual([]);
    expect(hollowBoxes('<li><template><script>"</template>')).toEqual([]);
  });
  it("幅 0 の文字(U+200B〜U+200D・U+2060・U+FEFF)だけの中身は、空とみなす。ふつうの文字が混ざれば拾わない", () => {
    for (const ch of ["\u200B", "\u200C", "\u200D", "\u2060", "\uFEFF"]) expect(hollowBoxes(`<li><span>${ch}</span></li>`), `U+${ch.charCodeAt(0).toString(16)}`).toEqual([`<li><span>${ch}</span></li>`]);
    expect(hollowBoxes("<li><span>\u200B</span>あ</li>")).toEqual([]);
  });
});

describe("事実の欄(factPaths)", () => {
  it("事実の欄を持つのは、料金・基本情報・数字・流れ・スタッフ・お知らせ・キャンペーン・対応エリア・事例・沿革の 10 種類", () => {
    expect(withFacts.map(([t]) => t).sort()).toEqual(["area", "campaign", "flow", "info", "news", "people", "price", "stats", "timeline", "works"].sort());
  });

  for (const [type] of withFacts) {
    for (const v of LP_SECTIONS[type].variants) {
      it(`${type}/${v.id}: 空にした事実の欄は、正規化のあとも空のまま。公開ページに空の枠・空の一覧が出ない`, () => {
        const s = emptied(type, v.id);
        const leaves = factLeaves(newSection(type, "a1") as LpSection);
        expect(leaves.length).toBeGreaterThan(0);
        for (const p of leaves) expect(getAt(s.props, p) ?? "").toBe("");
        const html = renderToStaticMarkup(createElement(LpSectionView, { section: s, data: FULL_DATA, text: plainText, editing: false }));
        expect(html).not.toMatch(/undefined|NaN|\[object/);
        expect(html).not.toMatch(/<(p|h[1-6]|li|dd|dt|dl|ul|ol|th|td|tr)(\s[^>]*)?>\s*<\/\1>/);
        // 中に空のタグだけが入っている枠(<li><span></span></li> など)も無い
        expect(hollowBoxes(html), "中をたどっても、見える文字も絵も無い枠").toEqual([]);
      });
    }
  }
});

describe("お金の欄(moneyPaths): 数字の意味の照らし合わせで「お金」とみなす欄", () => {
  it("moneyPaths を持つのは料金の価格だけ。どれも factPaths の中の場所", () => {
    const withMoney = Object.entries(SECTION_DEFS).filter(([, d]) => (d as { moneyPaths?: readonly string[] }).moneyPaths?.length);
    expect(withMoney.map(([t]) => t)).toEqual(["price"]);
    for (const [, d] of withMoney) for (const p of (d as { moneyPaths: readonly string[] }).moneyPaths) expect(d.factPaths).toContain(p);
  });
});
