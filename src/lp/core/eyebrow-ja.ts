// 英字ラベル(lp-eyebrow)の「日本語を含む」印(P8 の前の修正 F2)。
// 英字の書体に本物の斜体があるのは英字だけ。日本語の字を含むラベルだけ、偽の斜体(ブラウザが字を傾けて作る形)を止める(lp-style.css の .lp-eyebrow.lp-ja)。
// 英字だけのラベル(NEWS)は、これまでどおり(書体に斜体が無ければ、傾けた形)。印はクラス lp-ja で、新方式のページ(className に lp-eyebrow があるとき)だけ付く。従来方式の HTML は変わらない

/** 日本語の字(ひらがな・カタカナ・漢字・全角の記号・半角カナ)を 1 字でも含むか */
export const hasJapanese = (v: string): boolean => /[　-ヿ㐀-䶿一-鿿豈-﫿＀-￯]/.test(v);

/** 文章の className(先頭の空白なし)に、必要なら lp-ja を足す。lp-eyebrow が無い(従来方式・ほかの役割)ときは、そのまま返す */
export function withEyebrowJa(className: string, value: string): string {
  return /(^|\s)lp-eyebrow(\s|$)/.test(className) && hasJapanese(value) ? `${className} lp-ja` : className;
}
