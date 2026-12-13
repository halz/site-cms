// 電話の文字を「番号」と「補足(かっこで始まる説明)」に分ける(公開ページの情報の表の電話の行で、番号だけ途中で折り返さないため)。
// 決まり: 番号 = 数字・ハイフン・空白と、数字だけが入ったかっこ(「03(1234)5678」「+81 (0)3-1234-5678」「(03)1234-5678」)。
//        補足 = 番号のあとに続く、数字だけではないかっこから後ろ(「03-1234-5678(受付は…)」)。
//        かっこの無い補足(「03-1234-5678 受付 10 時〜」)と、補足の無い電話は、分けない(null)。
// 1 文字ずつ前へ進むだけ(正規表現の巻き戻しが無い)ので、長い入力でも遅くならない。全角の数字・かっこ・ハイフンも同じ決まり。

const OPEN = new Set(["(", "（"]);
const CLOSE = new Set([")", "）"]);
const DASH = new Set(["-", "‐", "−", "ー", "－", "‑", "–"]);
const isDigit = (c: string) => (c >= "0" && c <= "9") || (c >= "０" && c <= "９");
const isSpace = (c: string) => /\s/.test(c);

export type PhoneSplit = { head: string; rest: string };

/** 先頭から「番号の部分」を 1 文字ずつ読む。end = 番号の最後の文字の次、stop = 読み進めて止まった位置(番号として読めない文字の手前。最後まで読めたら文字の長さ)、digits = 番号の部分の数字の数。番号が読めなければ null */
function scanNumber(v: string): { end: number; stop: number; digits: number } | null {
  const n = v.length;
  let i = 0;
  if (v[i] === "+" || v[i] === "＋") i++;
  let end = -1; // 番号の最後の文字の次(最後の数字、または数字だけのかっこの閉じ)
  let digits = 0;
  while (i < n) {
    const c = v[i];
    if (isDigit(c)) {
      digits++;
      i++;
      end = i;
    } else if (DASH.has(c) || isSpace(c)) {
      i++;
    } else if (OPEN.has(c)) {
      // 数字・ハイフン・空白だけのかっこは、番号の一部
      let j = i + 1;
      let inner = 0;
      while (j < n && (isDigit(v[j]) || DASH.has(v[j]) || isSpace(v[j]))) {
        if (isDigit(v[j])) inner++;
        j++;
      }
      if (inner > 0 && j < n && CLOSE.has(v[j])) {
        digits += inner;
        i = j + 1;
        end = i;
      } else {
        break; // 数字だけではないかっこ = 補足の始まり
      }
    } else {
      break;
    }
  }
  if (end < 0 || digits < 2) return null;
  return { end, stop: i, digits };
}

export function splitPhone(v: string): PhoneSplit | null {
  const num = scanNumber(v);
  if (!num) return null;
  const { end } = num;
  const n = v.length;
  // 番号のあと(空白をとばして)、かっこで始まる補足が続くときだけ分ける
  let k = end;
  while (k < n && isSpace(v[k])) k++;
  if (k >= n || !OPEN.has(v[k])) return null;
  return { head: v.slice(0, end), rest: v.slice(end) };
}

/** 番号のうしろに、番号として読めない文字(かっこの補足・「受付 10 時〜」・「/ 090-…」など)が続くとき、番号の部分だけ(前後の空白なし)。
 *  末尾がハイフン・空白だけ(「03-1234-5678-」)のときや、番号が読めないときは null(= 補足なし。今までどおり入力のまま) */
export function phoneNumberPart(raw: string): string | null {
  const v = raw.trimStart(); // 先頭の空白があっても「+」を番号の頭として読む
  const num = scanNumber(v);
  if (!num) return null;
  return num.stop < v.length ? v.slice(0, num.end).trim() : null;
}

/** 電話のリンク(tel:)に入れる文字。数字と「+」だけを残す(今までの取り出し方)。ただし番号のうしろに補足が続くときは、補足の中の数字を入れず、番号の部分だけにする
 *  (「03-1234-5678(受付 10 時〜)」→ 0312345678。補足の数字が混ざると、押したときに違う番号にかかる)。リンクを作る所は、すべてこの関数を使う */
export function phoneDigits(v: string): string {
  return (phoneNumberPart(v) ?? v).replace(/[^\d+]/g, "");
}
