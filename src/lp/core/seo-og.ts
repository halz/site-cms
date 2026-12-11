// 自動で作るシェア用の画像(1200×630)に入れる文字を決め、行に割る(純関数。書体の読み込み・描画は server 側)。
// 画像の書体は、同梱した Noto Sans JP の 700(元の書体にある字を全部。src/lp/server/og/README.md)。
// 字の扱い(決定 14):
//  ・書体にある字は、そのまま描く(é・𠮷・髙・﨑・記号を含む)
//  ・除いてよいのは、絵文字と、目に見えない制御用の字だけ(異体字セレクタ・ゼロ幅の字・肌色や旗の部品)
//  ・店名に、それ以外の描けない字が 1 つでもあれば、画像は作らない(店名が空のときと同じ)。キャッチコピーにあれば、キャッチコピーだけ入れない
import { OG_FONT_RANGES } from "./seo-og-coverage";

// ---- 描ける字(書体の cmap と同じ。og-font.test.ts が 1 字ずつ照らす) ----

let ranges: Uint32Array | null = null;
function fontRanges(): Uint32Array {
  if (ranges) return ranges;
  const parts = OG_FONT_RANGES.split(",");
  const out = new Uint32Array(parts.length * 2);
  parts.forEach((p, i) => {
    const [a, b] = p.split("-");
    out[i * 2] = Number.parseInt(a, 16);
    out[i * 2 + 1] = b === undefined ? out[i * 2] : Number.parseInt(b, 16);
  });
  ranges = out;
  return out;
}

/** その字(コードポイント)が、同梱した書体にあるか */
export function ogCoveredCode(c: number): boolean {
  const r = fontRanges();
  let lo = 0;
  let hi = r.length / 2 - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (c < r[mid * 2]) hi = mid - 1;
    else if (c > r[mid * 2 + 1]) lo = mid + 1;
    else return true;
  }
  return false;
}

/** その 1 文字を、同梱した書体で描けるか */
export function ogCovered(ch: string): boolean {
  return ogCoveredCode(ch.codePointAt(0) ?? -1);
}

// ---- 描かずに除いてよい字 ----

/** 目に見えない制御用の字: 制御文字・書式の字(ゼロ幅の字・U+2060・U+FEFF・向きの印など)・異体字セレクタ(U+FE00〜FE0F・U+E0100〜E01EF) */
const INVISIBLE = /^[\p{Cc}\p{Cf}\p{Variation_Selector}]$/u;
/** 絵文字(とその部品): 絵文字・肌色・旗・囲み(U+20E3)。書体にある字(★・©・♪ など)は、書体にあるので先に描く */
const EMOJI = /^[\p{Extended_Pictographic}\p{Emoji_Modifier}\p{Regional_Indicator}⃣]$/u;

export const OG_NAME_MAX = 60;
export const OG_CATCH_MAX = 90;

type Cleaned = { text: string; undrawable: boolean };

function clean(v: string, max: number): Cleaned {
  let undrawable = false;
  let out = "";
  for (const ch of v.replace(/[\r\n\t\u2028\u2029]+/g, " ")) {
    if (INVISIBLE.test(ch)) continue;
    if (ogCovered(ch)) out += ch;
    else if (!EMOJI.test(ch)) undrawable = true;
  }
  const all = Array.from(out.replace(/\s+/g, " ").trim());
  // 上限を超えて切るとき、切った位置の直前が空白なら、空白を取り除いてから「…」を付ける(「Aoyama …」にしない)。上限以内の文は 1 字も変えない
  return { text: all.length > max ? `${all.slice(0, max - 1).join("").replace(/\s+$/u, "")}…` : all.join(""), undrawable };
}

/** 画像の見た目を変えたら上げる。画像の URL の目印(?v=)に入り、SNS やブラウザに残った古い画像を引き継がない */
export const OG_RENDER_VERSION = "2";

export type OgText = { name: string; catchphrase: string };

/**
 * 画像に入れる店名とキャッチコピー(絵文字・制御用の字を除き、長いものは「…」で切る)。
 * 店名が空、または店名に描けない字があるときは null(画像を作らない)。キャッチコピーに描けない字があるときは、キャッチコピーなし
 */
export function ogText(name: string, catchphrase: string): OgText | null {
  const n = clean(name, OG_NAME_MAX);
  if (!n.text || n.undrawable) return null;
  const c = clean(catchphrase, OG_CATCH_MAX);
  return { name: n.text, catchphrase: c.undrawable ? "" : c.text };
}

// ---- 行に割る ----

export const OG_WIDTH = 1200;
export const OG_HEIGHT = 630;
/** 左の帯(24px)と左右の余白(80px ずつ)を除いた、文字の入る幅 */
export const OG_TEXT_WIDTH = OG_WIDTH - 24 - 160;
/** 書体の字の幅の見積もりと描画のずれ(カーニング)に備える余り。行は、この幅に収める */
export const OG_LINE_WIDTH = OG_TEXT_WIDTH - 16;
/** 上下に残す余白の下限。文字の高さの合計はこれに収める */
export const OG_MAX_TEXT_HEIGHT = OG_HEIGHT - 2 * 55;
export const OG_NAME_SIZES = [88, 70, 56, 46, 40] as const;
export const OG_CATCH_SIZES = [44, 38, 32, 28] as const;
export const OG_NAME_LINE = 1.3;
export const OG_CATCH_LINE = 1.4;
export const OG_GAP = 32;

/** 1 字の幅(文字の大きさに対する倍率。書体の advance ÷ unitsPerEm) */
export type OgWidthOf = (codePoint: number) => number;

const isWide = (c: number) => (c >= 0x2e80 && c <= 0xa4cf) || (c >= 0xf900 && c <= 0xfaff) || (c >= 0xfe30 && c <= 0xfe4f) || (c >= 0xff00 && c <= 0xff60) || (c >= 0xffa0 && c <= 0xffef) || c >= 0x20000;
/** 行の先頭に来てはいけない字(閉じかっこ・句読点・小さいかな・長音など) */
const NO_LINE_START = new Set(Array.from("、。，．・：；？！゛゜ー」』）】〉》〕｝’”…‥々ゝゞヽヾぁぃぅぇぉっゃゅょゎァィゥェォッャュョヮヵヶ,.:;?!)]}"));
/** 行の終わりに来てはいけない字(開きかっこ) */
const NO_LINE_END = new Set(Array.from("「『（【〈《〔｛‘“([{"));

type Token = { chars: string[]; space: boolean; wide: boolean };

function tokens(text: string): Token[] {
  const out: Token[] = [];
  for (const ch of text) {
    const c = ch.codePointAt(0) ?? 0;
    if (ch === " ") out.push({ chars: [ch], space: true, wide: false });
    else if (isWide(c)) out.push({ chars: [ch], space: false, wide: true });
    else {
      const last = out[out.length - 1];
      if (last && !last.space && !last.wide) last.chars.push(ch);
      else out.push({ chars: [ch], space: false, wide: false });
    }
  }
  return out;
}

/**
 * 文字を、幅 maxWidth(px)に収まる行に割る。欧文は語の途中で折らない(1 行に入らない長い語だけ、字の途中で折る)。
 * 日本語は字の間で折る。行の頭に句読点・閉じかっこが来ないように、前の字を一緒に送る。1 字も落とさない。
 */
export function wrapLines(text: string, size: number, widthOf: OgWidthOf, maxWidth: number = OG_LINE_WIDTH): string[] {
  const w = (ch: string) => widthOf(ch.codePointAt(0) ?? 0) * size;
  const lines: string[][] = [];
  let cur: string[] = [];
  let curW = 0;
  const flush = () => {
    while (cur.length && cur[cur.length - 1] === " ") cur.pop();
    if (cur.length) lines.push(cur);
    cur = [];
    curW = 0;
  };
  const put = (ch: string) => {
    cur.push(ch);
    curW += w(ch);
  };
  /** 1 字を置く。入らなければ折る(行頭・行末の禁則つき) */
  const putChar = (ch: string) => {
    const cw = w(ch);
    if (curW + cw <= maxWidth || cur.length === 0) {
      put(ch);
      return;
    }
    const carry: string[] = [];
    const lastCh = cur[cur.length - 1];
    if (cur.length >= 2 && (NO_LINE_START.has(ch) || NO_LINE_END.has(lastCh)) && lastCh !== " ") {
      carry.push(cur.pop() as string);
      curW -= w(lastCh);
    }
    flush();
    for (const c of carry) put(c);
    put(ch);
  };
  for (const t of tokens(text)) {
    if (t.space) {
      if (cur.length) put(" ");
      continue;
    }
    if (t.wide) {
      putChar(t.chars[0]);
      continue;
    }
    const tw = t.chars.reduce((s, ch) => s + w(ch), 0);
    if (curW + tw <= maxWidth) {
      for (const ch of t.chars) put(ch);
    } else if (tw <= maxWidth) {
      flush();
      for (const ch of t.chars) put(ch);
    } else {
      for (const ch of t.chars) putChar(ch);
    }
  }
  flush();
  return lines.map((l) => l.join(""));
}

export type OgLayout = { nameLines: string[]; catchLines: string[]; nameSize: number; catchSize: number; height: number };

const startName = (len: number) => (len <= 12 ? 0 : len <= 20 ? 1 : len <= 32 ? 2 : 3);
const startCatch = (len: number) => (len <= 24 ? 0 : len <= 48 ? 1 : 2);

/**
 * 店名とキャッチコピーを、大きさと行に決める。文字の大きさは、長さに合わせて段階で決め(短い名前の見た目は変えない)、
 * 高さが画像に収まらないときだけ、店名(下限 40px)→ キャッチコピー(下限 28px)の順に 1 段ずつ小さくする。
 * 下限でも収まらないときは、これ以上小さくせず、そのまま返す(height が OG_MAX_TEXT_HEIGHT を超える)。
 */
export function layoutOg(text: OgText, widthOf: OgWidthOf): OgLayout {
  let ni = startName(Array.from(text.name).length);
  let ci = startCatch(Array.from(text.catchphrase).length);
  for (;;) {
    const nameSize = OG_NAME_SIZES[ni];
    const catchSize = OG_CATCH_SIZES[ci];
    const nameLines = wrapLines(text.name, nameSize, widthOf);
    const catchLines = text.catchphrase ? wrapLines(text.catchphrase, catchSize, widthOf) : [];
    const height = nameLines.length * nameSize * OG_NAME_LINE + (catchLines.length ? OG_GAP + catchLines.length * catchSize * OG_CATCH_LINE : 0);
    if (height <= OG_MAX_TEXT_HEIGHT) return { nameLines, catchLines, nameSize, catchSize, height };
    if (ni < OG_NAME_SIZES.length - 1) ni++;
    else if (ci < OG_CATCH_SIZES.length - 1) ci++;
    else return { nameLines, catchLines, nameSize, catchSize, height };
  }
}
