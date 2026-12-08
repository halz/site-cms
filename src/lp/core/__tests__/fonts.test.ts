// Web フォント(P5b): どのスタイルがどのフォント・太さを読むか(純関数)と、置いたファイル(public/site-assets/fonts)が、その決めと食い違わないこと
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { faceId, LP_FONT_LICENSE_PATH, LP_WEB_CSS_MAX_KB, LP_WEB_CSS_MAX_KB_WITH_BODY, LP_WEB_FONT_BASE, LP_WEB_JA_FAMILIES, LP_WEB_PLAN, lpWebFaceDir, lpWebFaces, lpWebFontCssHref, lpWebPlan } from "../fonts";
import { LP_FONTS } from "../palette";
import { LP_FONT_ROLE_STACKS, LP_STYLE_IDS, LP_STYLES, resolveTheme } from "../style";

const PUBLIC = join(__dirname, "../../../../public");
const FONT_DIR = join(PUBLIC, LP_WEB_FONT_BASE);
const read = (p: string) => readFileSync(join(PUBLIC, p), "utf8");

/** スタイルごとに読むフォント・太さ(仕様 5 章の「採用候補の組み合わせ」から、本文を端末標準にしたもの。本文まで読むのは、力強い・ポップだけ)。変えたら、この表も変える */
const EXPECTED: Record<string, { head: string; body: string | null; latin: string }> = {
  minimal: { head: "Zen Kaku Gothic New 500", body: null, latin: "Jost 500" },
  natural: { head: "Shippori Mincho 500", body: null, latin: "Cormorant Garamond 500 italic" },
  pop: { head: "Zen Maru Gothic 700", body: "Zen Maru Gothic 500", latin: "Jost 600" },
  classic: { head: "Zen Old Mincho 700", body: null, latin: "Cormorant Garamond 500 italic" },
  bold: { head: "Noto Sans JP 400..900", body: "Noto Sans JP 400..900", latin: "Oswald 600" },
};
const label = (f?: { family: string; weight: string; italic: boolean }) => (f ? `${f.family} ${f.weight}${f.italic ? " italic" : ""}` : null);

describe("どのスタイルが、どのフォントを読むか", () => {
  it.each(LP_STYLE_IDS)("%s: 見出し・本文・英字(表のとおり)", (style) => {
    const p = LP_WEB_PLAN[style];
    expect({ head: label(p.head), body: label(p.body), latin: label(p.latin) }).toEqual(EXPECTED[style]);
  });

  it("名前は、スタイルの定義(LP_STYLES.web)と同じ。太さは、スタイルの太さ(head・latin・本文のとき body)を含む", () => {
    const covers = (weight: string, w: number) => {
      const [a, b] = weight.split("..").map(Number);
      return b === undefined ? a === w : a <= w && w <= b;
    };
    for (const style of LP_STYLE_IDS) {
      const s = LP_STYLES[style];
      const p = LP_WEB_PLAN[style];
      for (const role of ["head", "body", "latin"] as const) {
        const f = p[role];
        if (!f) continue;
        expect(f.family, `${style} ${role}`).toBe(s.web[role]);
        expect(covers(f.weight, s.weight[role]), `${style} ${role} 太さ ${s.weight[role]} ⊂ ${f.weight}`).toBe(true);
      }
    }
  });

  it("1 ページで読むフォントは 3 種まで・1 種あたり 2〜3 本まで(可変フォントは 1 つの範囲で 1 ファイル群)。ほかのスタイルのフォントは入らない", () => {
    for (const style of LP_STYLE_IDS) {
      const faces = lpWebFaces(LP_WEB_PLAN[style]);
      const families = new Set(faces.map((f) => f.family));
      expect(families.size, style).toBeLessThanOrEqual(3);
      // 同じ家族を 2 つの太さで読むのは、ポップ(見出し 700 + 本文 500)だけ
      for (const fam of families) expect(faces.filter((f) => f.family === fam).length, `${style} ${fam}`).toBeLessThanOrEqual(style === "pop" && fam === "Zen Maru Gothic" ? 2 : 1);
    }
    expect(lpWebFaces(LP_WEB_PLAN.pop).map(faceId)).toEqual(["zen-maru-gothic-700", "zen-maru-gothic-500", "jost-600"]);
    // 見出しと本文が同じフォント・太さなら 1 本にまとまる(力強い・カタログの Noto Sans JP)
    expect(lpWebFaces(LP_WEB_PLAN.bold).map((f) => f.family)).toEqual(["Noto Sans JP", "Oswald"]);
    expect(lpWebFaces(LP_WEB_PLAN.minimal).map((f) => f.family)).toEqual(["Zen Kaku Gothic New", "Jost"]);
  });

  it("読み込むのは、スタイルがあり、書体が「スタイルの書体」のときだけ(従来方式・ゴシック体・明朝体は何も読み込まない)", () => {
    for (const style of LP_STYLE_IDS) {
      expect(lpWebPlan(style, "style")).toBe(LP_WEB_PLAN[style]);
      expect(lpWebPlan(style, "sans")).toBeNull();
      expect(lpWebPlan(style, "serif")).toBeNull();
    }
    expect(lpWebPlan(undefined, "style")).toBeNull();
    expect(lpWebPlan(undefined, "sans")).toBeNull();
  });

  it("resolveTheme: Web フォントの CSS は、スタイル + 「スタイルの書体」のときだけ(スタイルごとに 1 本)。従来方式は何も足さない", () => {
    for (const style of LP_STYLE_IDS) {
      const look = resolveTheme({ palette: "linen", font: "style", style });
      expect(look.webCss).toBe(lpWebFontCssHref(style));
      expect(look.attrs).toHaveProperty("data-lp-webfont");
      for (const font of ["sans", "serif"] as const) {
        const l = resolveTheme({ palette: "linen", font, style });
        expect(l.webCss).toBeNull();
        expect(l.attrs).not.toHaveProperty("data-lp-webfont");
      }
    }
    for (const font of ["sans", "serif"] as const) {
      const legacy = resolveTheme({ palette: "linen", font });
      expect(legacy.webCss).toBeNull();
      expect(legacy.attrs).toEqual({});
      expect(Object.keys(legacy.vars).sort()).toEqual(["--lp-accent", "--lp-accent-fg", "--lp-bg", "--lp-fg", "--lp-line", "--lp-muted", "--lp-surface"]);
      expect(legacy.fontFamily).toBe(LP_FONTS[font].stack);
    }
  });

  it("font-family の後ろは、役割の端末標準の並び(Web フォントが無い・読み込めないときの代わり)。先頭に足すのは、読み込む役割だけ", () => {
    for (const style of LP_STYLE_IDS) {
      const v = resolveTheme({ palette: "linen", font: "style", style }).vars;
      const s = LP_STYLES[style];
      for (const [role, k] of [["head", "--lp-font-head"], ["body", "--lp-font-body"], ["latin", "--lp-font-latin"]] as const) {
        const device = LP_FONT_ROLE_STACKS[s.fonts[role]];
        expect(v[k], `${style} ${role}`).toBe(LP_WEB_PLAN[style][role] ? `"${s.web[role]}", ${device}` : device);
      }
    }
  });

  it("ポップの本文は、Web フォントを読むので、Zen Maru Gothic が先頭。読まないページ(書体がゴシック体・従来方式)の並びは変わらない", () => {
    const v = resolveTheme({ palette: "linen", font: "style", style: "pop" }).vars;
    expect(v["--lp-font-body"]).toBe(`"Zen Maru Gothic", ${LP_FONT_ROLE_STACKS.maru}`);
    expect(v["--lp-font-body"]).toMatch(/^"Zen Maru Gothic", "Hiragino Maru Gothic ProN", /);
    const sans = resolveTheme({ palette: "linen", font: "sans", style: "pop" }).vars;
    expect(sans["--lp-font-body"]).toBe(LP_FONTS.sans.stack);
  });

  it("本文を Web フォントにしないスタイルの本文は、端末標準のまま(和の本文: 端末の明朝の並び)", () => {
    for (const style of ["minimal", "natural", "classic"] as const) {
      const v = resolveTheme({ palette: "linen", font: "style", style }).vars;
      expect(v["--lp-font-body"], style).toBe(LP_FONT_ROLE_STACKS[LP_STYLES[style].fonts.body]);
    }
    // 和の本文の並び(仕様 5 章は "Hiragino Mincho ProN","Yu Mincho","YuMincho","Noto Serif CJK JP","Noto Serif JP",serif。いまは YuMincho・Noto Serif CJK JP が無く、MS PMincho がある。
    // 端末の書体のページの見た目を変えないため、今回は変えない = 現状を固定して、変えたときに気づけるようにする)
    expect(LP_FONT_ROLE_STACKS.mincho).toBe('"Hiragino Mincho ProN", "Yu Mincho", "Noto Serif JP", "MS PMincho", serif');
  });
});

describe("置いたファイル(public/site-assets/fonts)", () => {
  it("公開パスは /site-assets/ の下(ログイン不要・独自ドメインでも出る)。ライセンスの全文のパスは LICENSE.txt", () => {
    expect(LP_WEB_FONT_BASE).toBe("/site-assets/fonts");
    expect(LP_FONT_LICENSE_PATH).toBe("/site-assets/fonts/LICENSE.txt");
    expect(existsSync(join(PUBLIC, LP_FONT_LICENSE_PATH))).toBe(true);
  });

  it.each(LP_STYLE_IDS)("%s: CSS は、そのスタイルのフォントだけ。url() のファイルが全部ある。font-display: swap。外のサイトを指さない", (style) => {
    const href = lpWebFontCssHref(style);
    const css = read(href);
    const faces = lpWebFaces(LP_WEB_PLAN[style]);
    const rules = css.match(/@font-face\s*\{[^}]*\}/g) ?? [];
    expect(rules.length).toBeGreaterThan(0);
    const families = new Set<string>();
    const dirs = faces.map(lpWebFaceDir);
    for (const r of rules) {
      families.add(/font-family:\s*'([^']+)'/.exec(r)![1]);
      expect(r).toMatch(/font-display:\s*swap;/);
      expect(r).toMatch(/format\('woff2'\)/);
      const url = /url\(([^)]+)\)/.exec(r)![1];
      expect(url, "外のサイトを指さない").toMatch(/^\/site-assets\/fonts\/v1\//);
      expect(dirs.some((d) => url.startsWith(`${d}/`)), `${style}: ${url} は、このスタイルのフォルダー以外`).toBe(true);
      expect(existsSync(join(PUBLIC, url)), url).toBe(true);
      expect(r).toMatch(/unicode-range:/);
    }
    expect([...families].sort()).toEqual([...new Set(faces.map((f) => f.family))].sort());
    expect(css).not.toMatch(/https?:\/\/|@import/);
    // 日本語のフォントは字を分割して配る(unicode-range)。1 本の CSS の宣言が 100 を超える = 全部を 1 本にしていない
    for (const f of faces.filter((x) => (LP_WEB_JA_FAMILIES as readonly string[]).includes(x.family)))
      expect(rules.filter((r) => r.includes(`${lpWebFaceDir(f)}/`)).length, `${style} ${f.family}`).toBeGreaterThan(100);
  });

  it("表示をふさぐ CSS は、スタイルごとに 50KB(gzip)以内。本文まで Web フォントで読むスタイル(力強い・ポップ)だけ 60KB 以内", () => {
    expect(LP_STYLE_IDS.filter((s) => LP_WEB_PLAN[s].body)).toEqual(["pop", "bold"]);
    for (const style of LP_STYLE_IDS) {
      const gz = gzipSync(readFileSync(join(PUBLIC, lpWebFontCssHref(style))), { level: 9 }).length;
      const max = LP_WEB_PLAN[style].body ? LP_WEB_CSS_MAX_KB_WITH_BODY : LP_WEB_CSS_MAX_KB;
      expect(gz, `${style} ${gz}B`).toBeLessThan(max * 1024);
    }
  });

  it("フォントのファイル: すべて woff2。どのスタイルの CSS からも指されていないファイルは無い。リポジトリに入れる合計は 20MB 未満", () => {
    const referenced = new Set<string>();
    for (const style of LP_STYLE_IDS) for (const m of read(lpWebFontCssHref(style)).matchAll(/url\(([^)]+)\)/g)) referenced.add(m[1]);
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const e of readdirSync(dir, { withFileTypes: true })) {
        const p = join(dir, e.name);
        if (e.isDirectory()) walk(p);
        else files.push(p);
      }
    };
    walk(join(FONT_DIR, "v1"));
    expect(files.length).toBeGreaterThan(0);
    let total = 0;
    for (const f of files) {
      const rel = f.slice(PUBLIC.length);
      expect(referenced.has(rel), `${rel} はどの CSS からも使われていない`).toBe(true);
      expect(readFileSync(f).subarray(0, 4).toString("latin1"), rel).toBe("wOF2"); // 配られている形のまま(加工していない woff2)
      total += statSync(f).size;
    }
    expect(files.length).toBe(referenced.size);
    expect(total).toBeLessThan(20 * 1024 * 1024);
  });

  it("フォルダーの名前 = faceId(名前・太さ・斜体)", () => {
    const dirs = readdirSync(join(FONT_DIR, "v1")).sort();
    const ids = [...new Set(LP_STYLE_IDS.flatMap((s) => lpWebFaces(LP_WEB_PLAN[s]).map(faceId)))].sort();
    expect(dirs).toEqual(ids);
  });
});

describe("ライセンス(SIL OFL 1.1)の全文", () => {
  const text = readFileSync(join(PUBLIC, LP_FONT_LICENSE_PATH), "utf8");
  const families = [...new Set(LP_STYLE_IDS.flatMap((s) => lpWebFaces(LP_WEB_PLAN[s]).map((f) => f.family)))];

  it("使う 8 つのフォントすべての著作権表示とライセンス全文がある(OFL.txt のまま)", () => {
    expect(families).toHaveLength(8);
    const sections = text.split(/\n={78}\n/);
    for (const fam of families) {
      const i = sections.findIndex((s) => s.trim() === fam || s.trim().startsWith(`${fam}\nSource:`));
      expect(i, fam).toBeGreaterThan(0);
      const body = sections[i + 1] ?? "";
      expect(body, fam).toMatch(/Copyright/);
      expect(body, fam).toContain("SIL OPEN FONT LICENSE Version 1.1");
      expect(body, fam).toContain("PERMISSION & CONDITIONS");
      expect(body, fam).toContain("DISCLAIMER");
    }
    expect(text).toContain("https://github.com/google/fonts");
  });
});

describe("lp-style.css: 規則の詳しさ(specificity)は全部 0", () => {
  // セレクタ全体を 1 つの :where(...) で包む(疑似要素 ::before・::after だけ外に付けてよい)。:where の中は詳しさを数えないので、0 になる
  const css = readFileSync(join(__dirname, "../../ui/lp-style.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  const preludes = [...css.matchAll(/([^{};]+)\{/g)].map((m) => m[1].trim()).filter((p) => !p.startsWith("@"));
  const splitTop = (s: string) => {
    const out: string[] = [];
    let d = 0;
    let cur = "";
    for (const ch of s) {
      if (ch === "(" || ch === "[") d++;
      if (ch === ")" || ch === "]") d--;
      if (ch === "," && d === 0) {
        out.push(cur.trim());
        cur = "";
      } else cur += ch;
    }
    out.push(cur.trim());
    return out;
  };
  const whole = (sel: string) => {
    if (!sel.startsWith(":where(")) return false;
    let d = 0;
    for (let i = 6; i < sel.length; i++) {
      if (sel[i] === "(") d++;
      else if (sel[i] === ")" && --d === 0) return /^(::[a-z-]+)?$/.test(sel.slice(i + 1));
    }
    return false;
  };

  it("規則が 60 以上ある(正規表現が空振りしていない)", () => {
    expect(preludes.length).toBeGreaterThan(60);
  });
  it("どのセレクタも、全体が 1 つの :where(...)(+ 疑似要素)", () => {
    const bad = preludes.flatMap(splitTop).filter((s) => !whole(s));
    expect(bad).toEqual([]);
  });
  it("ヘッダー・固定ボタンの個別の CSS が、スタイルの値に勝たないよう、スタイルが変える宣言は :where()(詳しさ 0)に置いてある(あとに書いたほうが勝つ)", () => {
    const header = readFileSync(join(__dirname, "../../ui/lp-header.css"), "utf8");
    const fixed = readFileSync(join(__dirname, "../../ui/lp-fixed-cta.css"), "utf8");
    const block = (src: string, sel: string) => src.match(new RegExp(`(?:^|\\n)${sel.replace(/[.()]/g, "\\$&")}\\s*\\{([^}]*)\\}`))?.[1] ?? "";
    expect(block(header, ".lp-header-brand")).not.toMatch(/font-weight/);
    expect(block(header, ":where(.lp-header-brand)")).toMatch(/font-weight:\s*600/);
    expect(block(header, ".lp-header-cta")).not.toMatch(/font-weight|border-radius/);
    expect(block(header, ":where(.lp-header-cta)")).toMatch(/border-radius:\s*999px/);
    expect(block(fixed, ".lp-fixed-btn")).not.toMatch(/font-weight/);
    expect(block(fixed, ":where(.lp-fixed-btn)")).toMatch(/font-weight:\s*600/);
    expect(block(fixed, ".lp-fixed-side")).not.toMatch(/border-radius/);
    expect(block(fixed, ":where(.lp-fixed-side)")).toMatch(/border-radius:\s*12px 0 0 12px/);
  });
});
