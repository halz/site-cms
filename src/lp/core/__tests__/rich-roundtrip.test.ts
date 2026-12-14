// 太字・リンクの書き戻し(serializeRich)の往復: parseRich(serializeRich(nodes)) が nodes と同じになる。
// 装飾を外した結果、文字として書いた「**B**」「[B](/menu)」が、あとから装飾・リンクとして読み直されない(レビューの再現 ①〜③)。
// 手で書いた例と、乱数(記号・バックスラッシュ・入れ子の組み合わせ)で固定する。数を増やすときは RUNS を変える
import { isDeepStrictEqual } from "node:util";
import { describe, expect, it } from "vitest";
import { applyProposal } from "../ai";
import { type LpSectionOf, newSection } from "../doc";
import { groupChars, keepKnownLinks, normalizeRich, parseRich, removeLink, type RichNode, richChars, richPlain, serializeRich, setLink, toggleBold } from "../rich";

const text = (s: string): RichNode => ({ t: "text", s });
const links = (v: string) => parseRich(v).filter((n) => n.t === "link");

describe("再現 ①: 最後の太字を外しても、文字として書いたものが装飾にならない", () => {
  it("`**A** \\[B](/menu)` の A の太字を外す: B はリンクにならない(見える文字は `A [B](/menu)` のまま)", () => {
    const value = "**A** \\[B](/menu)";
    const r = toggleBold(value, 2, 3)!;
    expect(parseRich(r.value)).toEqual([text("A [B](/menu)")]);
    expect(richPlain(r.value)).toBe("A [B](/menu)");
    expect(links(r.value)).toEqual([]);
  });
  it("文字として書いた `**B**` も、太字にならない", () => {
    const r = toggleBold("**A** \\*\\*B\\*\\*", 2, 3)!;
    expect(parseRich(r.value)).toEqual([text("A **B**")]);
  });
  it("最後のリンクを外しても、文字として書いたリンクの形は復活しない", () => {
    const value = "[A](/a) \\[B](/menu)";
    const r = removeLink(value, 1, 2)!;
    expect(parseRich(r.value)).toEqual([text("A [B](/menu)")]);
  });
  it("太字をもう一度付けても、元に戻る(別の記号が混ざらない)", () => {
    const off = toggleBold("**A** \\[B](/menu)", 2, 3)!;
    const on = toggleBold(off.value, off.start, off.end)!;
    expect(parseRich(on.value)).toEqual(parseRich("**A** \\[B](/menu)"));
  });
});

describe("再現 ②: 保存時の整え(normalizeRich)で、文字として書いたものがリンクにならない", () => {
  it("`[A](javascript:x) \\[B](/menu)`: 使えない行き先を外しても、見える文字・リンクの有無は同じ", () => {
    const value = "[A](javascript:x) \\[B](/menu)";
    const out = normalizeRich(value);
    expect(richPlain(out)).toBe(richPlain(value));
    expect(richPlain(out)).toBe("A [B](/menu)");
    expect(links(out)).toEqual([]);
    expect(normalizeRich(out)).toBe(out); // もう一度整えても変わらない
  });
});

describe("再現 ③: AI の案から、元に無い行き先を作らない", () => {
  const ORIGINAL = "元の本文";
  const PROPOSED = "[A](https://example.com/a) \\[B](https://example.com/b)";
  it("keepKnownLinks: A を除いたあと、B は文字のまま", () => {
    const out = keepKnownLinks(ORIGINAL, PROPOSED);
    expect(links(out)).toEqual([]);
    expect(richPlain(out)).toBe("A [B](https://example.com/b)");
  });
  it("実際の applyProposal(concept の本文): 結果にリンクが無い", () => {
    const sec = newSection("concept", "c") as LpSectionOf<"concept">;
    const base = { ...sec, props: { ...sec.props, body: ORIGINAL } } as LpSectionOf<"concept">;
    const next = applyProposal(base, { body: PROPOSED }, null) as LpSectionOf<"concept">;
    expect(links(next.props.body)).toEqual([]);
    expect(richPlain(next.props.body)).toBe("A [B](https://example.com/b)");
  });
  it("元の本文にあるリンクは残す(元にある行き先だけ)。ほかは文字にして、記号の形の文字は復活させない", () => {
    const out = keepKnownLinks("[旧](/menu)", "[新](/menu) [別](https://example.com/x) \\[C](/c)");
    expect(links(out).map((n) => (n as { href: string }).href)).toEqual(["/menu"]);
    expect(richPlain(out)).toBe("新 別 [C](/c)");
  });
});

describe("書き戻しの規則", () => {
  it("記号を使っていない文章は、1 バイトも変えない(バックスラッシュも)", () => {
    for (const v of ["", "ふつう", "a\\*b", "C:\\dir\\*", "\\\\", "1 ** 2", "[ ]", "a ] b ( c )", "**", "****", "[a](", "\\"]) {
      expect(richChars(v).markup, v).toBe(false);
      expect(normalizeRich(v), v).toBe(v);
      expect(serializeRich(parseRich(v)), v).toBe(v);
    }
  });
  it("文字が記号の形をしていて装飾が無いときだけ、最初の 1 文字を「[字](#)」で包む(「#」だけの行き先は使えない行き先なので、リンクにならない)", () => {
    expect(serializeRich([text("A [B](/menu)")])).toBe("[A](#) \\[B\\](/menu)");
    expect(serializeRich([text("\n**B**")])).toBe("\n[\\*](#)\\*B\\*\\*");
    expect(parseRich("[A](#) \\[B](/menu)")).toEqual([text("A [B](/menu)")]);
    // サロゲートペアを割らない
    expect(serializeRich([text("😀 **B**")])).toBe("[😀](#) \\*\\*B\\*\\*");
  });
  it("装飾があるときは、文字の \\ * [ ] の前に「\\」を足す(従来どおり)", () => {
    expect(serializeRich([{ t: "bold", s: "a" } as RichNode, text(" *b* [c]")])).toBe("**a** \\*b\\* \\[c\\]");
  });
  it("装飾を外したあとの文章に、さらに操作しても(太字を付ける・リンクを付ける)、元の文字が装飾にならない", () => {
    const base = toggleBold("**A** \\[B](/menu)", 2, 3)!.value; // [A](#) \[B\](/menu)
    const visible = richChars(base).chars;
    const link = setLink(base, visible[0].a, visible[0].b, "/a")!;
    expect(parseRich(link.value)).toEqual([{ t: "link", href: "/a", external: false, c: [text("A")] }, text(" [B](/menu)")]);
    const bi = visible.findIndex((c) => c.ch === "B");
    const bold = toggleBold(base, visible[bi].a, visible[bi].b)!;
    expect(richPlain(bold.value)).toBe("A [B](/menu)");
    expect(parseRich(bold.value)).toEqual([text("A ["), { t: "bold", s: "B" }, text("](/menu)")]);
  });
});

// ---- 乱数(同じ種で毎回同じ並び。ズレたら入力を表示する) ----
const RUNS = 20000;
const PIECES = ["**", "*", "[", "]", "(", ")", "\\", "\\\\", "\\*", "\\[", "\\]", "a", "あ", "😀", " ", "\n", "https://x.jp", "/p", "#", "#a", "javascript:x", "tel:03", "](", "](/m)", "](#)", "[a](/m)", "**a**", "[**a**](/m)", "\\[b](/m)", "\\*\\*b\\*\\*", "x y", "](備考)", "](1)", "[注](備考)", "[x](foo/bar)", "[**注**](備考)", "[x](foo"];
function rnd(seed: number) {
  let s = seed;
  return () => (s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
}
// 20000 回の繰り返しの中で、毎回「入力 …」の説明文(JSON.stringify)を作ると、遅い(1 つのテストが約 1.2 秒。負荷が高いと 5 秒の時間切れになった)。
// 一致したときは何も作らず、ズレたときだけ説明文を作って、vitest の expect で差分を出す(検査の内容は同じ。時間切れは延ばしていない)
const eq = (got: unknown, want: unknown, ctx: () => string) => {
  if (!isDeepStrictEqual(got, want)) expect(got, ctx()).toEqual(want);
};
const same = (got: unknown, want: unknown, ctx: () => string) => {
  if (!Object.is(got, want)) expect(got, ctx()).toBe(want);
};
const gen = (r: () => number) => Array.from({ length: 1 + Math.floor(r() * 12) }, () => PIECES[Math.floor(r() * PIECES.length)]).join("");

describe(`乱数 ${RUNS} 通り: 書き戻しの往復`, () => {
  it("parseRich(serializeRich(nodes)) が nodes と同じ(文字・太字・リンク・行き先)。もう一度書き戻しても同じ文字列", () => {
    const r = rnd(20241208);
    for (let n = 0; n < RUNS; n++) {
      const v = gen(r);
      const nodes = parseRich(v);
      const out = serializeRich(nodes);
      eq(parseRich(out), nodes, () => `入力 ${JSON.stringify(v)} → ${JSON.stringify(out)}`);
      same(serializeRich(parseRich(out)), out, () => `入力 ${JSON.stringify(v)}`);
    }
  });
  it("normalizeRich: 読み直した結果が元と同じ。記号の無い文章は 1 バイトも変えない。もう一度整えても同じ", () => {
    const r = rnd(7);
    for (let n = 0; n < RUNS; n++) {
      const v = gen(r);
      const out = normalizeRich(v);
      eq(parseRich(out), parseRich(v), () => `入力 ${JSON.stringify(v)} → ${JSON.stringify(out)}`);
      if (!richChars(v).markup) same(out, v, () => `入力 ${JSON.stringify(v)}`);
      same(normalizeRich(out), out, () => `入力 ${JSON.stringify(v)}`);
    }
  });
  it("装飾の操作(太字・リンクの付け外し): 範囲の外の文字の見え方・装飾・行き先は変わらない。見える文字は変わらない", () => {
    const r = rnd(99);
    for (let n = 0; n < RUNS; n++) {
      const v = gen(r);
      const a = Math.floor(r() * (v.length + 1));
      const b = Math.min(v.length, a + Math.floor(r() * 6));
      const before = richChars(v).chars;
      const ops = [toggleBold(v, a, b), setLink(v, a, b, "/z"), removeLink(v, a, b)];
      for (const [i, e] of ops.entries()) {
        if (!e) continue;
        const after = richChars(e.value).chars;
        const ctx = () => `入力 ${JSON.stringify(v)} 範囲 ${a}-${b} 操作 ${i} → ${JSON.stringify(e.value)}`;
        same(after.map((c) => c.ch).join(""), before.map((c) => c.ch).join(""), ctx);
        // 範囲に掛からなかった文字(a〜b の外)は、装飾も行き先もそのまま
        const touched = (c: { a: number; b: number }) => c.b > a && c.a < b;
        // 付けた範囲の外は、見える文字ごとの装飾・行き先がそのまま。範囲の中は、操作どおり(太字: すべて太字か、すべて外す / リンク: 行き先 /z)
        if (i < 2) {
          const solid = before.filter((c) => touched(c) && !/\s/.test(c.ch));
          const on = !solid.every((c) => c.bold);
          const expected = before.map((c) => (!touched(c) || c.ch === "\n" ? c : i === 0 ? { ...c, bold: on } : { ...c, href: "/z" }));
          eq(parseRich(e.value), groupChars(expected), ctx);
        }
        before.forEach((c, k) => {
          if (/\s/.test(c.ch)) return; // 太字の前後の空白は、太字から外れる(groupChars の決まり)
          same(i === 0 ? after[k].href : after[k].bold, i === 0 ? c.href : c.bold, ctx);
        });
      }
    }
  });
});

// ---- 文字のままの形(「[x](備考…)」)の範囲の中からリンクが生まれない。範囲のうしろの読み方は、うしろの文だけを読んだときと同じ(カード t7b 追記 1) ----
describe("乱数 5000 通り: 文字のままの形に、うしろの文を足す", () => {
  // 空白と「)」を含まない材料。形 = `[x](備考` + 材料 + `)`(行き先は「備」で始まるので、使えず、行き先らしくもない)
  const INNER = ["[押す](https://evil.example", "[a](/access", "](/menu", "**", "\\[", "[", "]", "(", "*", "a", "あ", "😀", "#", "/p", "tel:03", "\\", "[x](foo"];
  const TAIL = ["[b](/menu)", "[d](https://e.com)", "**c**", "**", "\\*", ")", "(", " ", "\n", "文", "[z](備考)", "[**e**](/access)", "](/menu)"];
  const pick = (r: () => number, from: string[], max: number) => Array.from({ length: Math.floor(r() * max) }, () => from[Math.floor(r() * from.length)]).join("");
  it("(a) 形の範囲の中に、行き先を持つ字が 1 つも無い (b) 範囲のうしろの字の行き先は、うしろの文だけを読んだときと同じ", () => {
    const r = rnd(20261214);
    for (let n = 0; n < 5000; n++) {
      const form = `${r() < 0.3 ? "料金" : ""}[x](備考${pick(r, INNER, 6)})`;
      const tail = pick(r, TAIL, 8);
      const v = form + tail;
      const hrefsOf = (s: string, from: number) => richChars(s).chars.filter((c) => c.a >= from && c.href !== null).map((c) => [c.ch, c.href]);
      const ctx = () => `入力 ${JSON.stringify(v)}(形 ${JSON.stringify(form)})`;
      const inside = richChars(v).chars.filter((c) => c.a < form.length && c.href !== null);
      same(inside.length, 0, ctx);
      eq(hrefsOf(v, form.length), hrefsOf(tail, 0), ctx);
    }
  });
});
