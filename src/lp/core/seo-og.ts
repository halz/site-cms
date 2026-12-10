// 自動で作るシェア用の画像(1200×630)に入れる文字を決める(純関数)。
// 画像の書体は、同梱した日本語の書体(Noto Sans JP の 700。JIS X 0208 の全字・英数字・半角カナ)だけ。
// 書体に無い字(絵文字・ごくまれな字)は、□ にならないよう文字ごと除く。店名が全部なくなったら画像は作らない(粗い画像は出さない)。

/** 書体に入れてある、ふつうの記号(JIS X 0208 のほかに足した字) */
const EXTRA = " 　ー―−～〜—…";

/** EUC-JP(JIS X 0208 + NEC・IBM の拡張)の字のうち、元の書体(Noto Sans JP)にも無い字 */
const NOT_IN_FONT = "\u2252";

let jis: Set<string> | null = null;
function jisSet(): Set<string> {
  if (jis) return jis;
  const dec = new TextDecoder("euc-jp", { fatal: true });
  const s = new Set<string>();
  for (let hi = 0xa1; hi <= 0xfe; hi++) {
    for (let lo = 0xa1; lo <= 0xfe; lo++) {
      try {
        s.add(dec.decode(new Uint8Array([hi, lo])));
      } catch {
        /* 割り当てなし */
      }
    }
  }
  jis = s;
  return s;
}

/** その 1 文字を、同梱した書体で描けるか */
export function ogCovered(ch: string): boolean {
  const c = ch.codePointAt(0) ?? 0;
  if (c >= 0x20 && c <= 0x7e) return true;
  if (c >= 0xff61 && c <= 0xff9f) return true;
  if (NOT_IN_FONT.includes(ch)) return false;
  return EXTRA.includes(ch) || jisSet().has(ch);
}

export const OG_NAME_MAX = 60;
export const OG_CATCH_MAX = 90;

const clean = (v: string, max: number): string => {
  const chars = Array.from(v.replace(/[\r\n\t\u2028\u2029]+/g, " "))
    .filter((ch) => ogCovered(ch))
    .join("")
    .replace(/\s+/g, " ")
    .trim();
  const all = Array.from(chars);
  return all.length > max ? `${all.slice(0, max - 1).join("")}…` : chars;
};

export type OgText = { name: string; catchphrase: string; nameSize: number; catchSize: number };

/** 画像に入れる店名とキャッチコピー(描ける字だけ。長いものは切る)と、文字の大きさ。店名が空なら null(画像を作らない) */
export function ogText(name: string, catchphrase: string): OgText | null {
  const n = clean(name, OG_NAME_MAX);
  if (!n) return null;
  const c = clean(catchphrase, OG_CATCH_MAX);
  const nl = Array.from(n).length;
  const cl = Array.from(c).length;
  return {
    name: n,
    catchphrase: c,
    nameSize: nl <= 12 ? 88 : nl <= 20 ? 70 : nl <= 32 ? 56 : 46,
    catchSize: cl <= 24 ? 44 : cl <= 48 ? 38 : 32,
  };
}
