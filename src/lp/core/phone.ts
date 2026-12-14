// 電話の文字を「番号」と「補足(かっこで始まる説明)」に分ける(公開ページの情報の表の電話の行で、番号だけ途中で折り返さないため)。
// 決まり: 番号 = 数字・ハイフン・空白と、数字だけが入ったかっこ(「03(1234)5678」「+81 (0)3-1234-5678」「(03)1234-5678」)。
//        補足 = 番号のあとに続く、数字だけではないかっこから後ろ(「03-1234-5678(受付は…)」)。
//        かっこの無い補足(「03-1234-5678 受付 10 時〜」)と、補足の無い電話は、分けない(null)。
// 1 文字ずつ前へ進むだけ(正規表現の巻き戻しが無い)ので、長い入力でも遅くならない。全角の数字・かっこ・ハイフンも同じ決まり。
//
// 電話のリンク(tel:)と構造化データ(telephone)に使う「番号の部分」(phoneNumberPart / phoneDigits)は、splitPhone(見た目の分け方。この決まりは使わない)より先まで読む:
//   R1 前に付いた言葉: 先頭のかたまりの数字が 6 個に満たないとき、左から順に探して、数字が 6 個以上ある最初のかたまりを番号にする(「TEL 03-…」「10時〜19時 03-…」)。見つからなければ今までどおり。
//   R2 国内の番号の桁: 0 で始まる番号は、先頭 3 桁が 020・050・060・070・080・090 なら 11 桁、それ以外は 10 桁。数字がちょうどその桁に達して、次の文字が空白で、そのあとに(ハイフン・空白だけではない)文字が続くなら、そこで番号を終える。
//   R3 そのほかは今までどおり: 「+」で始まる・0 以外で始まる・桁に達しない・達したあとに数字・ハイフン・かっこがすぐ続く番号。

const OPEN = new Set(["(", "（"]);
const CLOSE = new Set([")", "）"]);
const DASH = new Set(["-", "‐", "−", "ー", "－", "‑", "–"]);
const isDigit = (c: string) => (c >= "0" && c <= "9") || (c >= "０" && c <= "９");
const isSpace = (c: string) => /\s/.test(c);

export type PhoneSplit = { head: string; rest: string };

const ELEVEN = new Set(["020", "050", "060", "070", "080", "090"]);
const halfDigit = (c: string) => (c >= "０" && c <= "９" ? String.fromCharCode(c.charCodeAt(0) - 0xfee0) : c);

/** v[at](開きかっこ)から始まるかっこが、数字・ハイフン・空白だけが入って閉じているか(「(03)」「（０３）」)。数字だけではないかっこは補足の始まり */
function digitsOnlyParen(v: string, at: number): boolean {
  let j = at + 1;
  let inner = 0;
  while (j < v.length && (isDigit(v[j]) || DASH.has(v[j]) || isSpace(v[j]))) {
    if (isDigit(v[j])) inner++;
    j++;
  }
  return inner > 0 && j < v.length && CLOSE.has(v[j]);
}

type Scan = { end: number; stop: number; digits: number; cut: boolean };

/** v の start から「番号の部分」を 1 文字ずつ読む。end = 番号の最後の文字の次(読めなければ -1)、stop = 読み進めて止まった位置(番号として読めない文字の手前。最後まで読めたら文字の長さ)、digits = 番号の部分の数字の数、
 *  cut = R2(決まった桁に達して空白で終えた)で止めたとき true。rule = false のときは R2 をかけない(splitPhone と、今までの読み方) */
function scanFrom(v: string, start: number, rule: boolean): Scan {
  const n = v.length;
  let i = start;
  if (v[i] === "+" || v[i] === "＋") i++;
  const plus = i > start;
  let end = -1; // 番号の最後の文字の次(最後の数字、または数字だけのかっこの閉じ)
  let digits = 0;
  let head = ""; // 先頭 3 桁(R2 の桁数を決める)
  let want = 0; // R2 の桁数(0 = 決まっていない / R2 の対象ではない)
  // 数字がちょうど R2 の桁に達して、次が空白で、そのあとに(ハイフン・空白だけではない)文字が続くか
  const cutHere = (at: number) => {
    if (!want || digits !== want || at >= n || !isSpace(v[at])) return false;
    let k = at;
    while (k < n && isSpace(v[k])) k++;
    // 空白のあとに「数字だけではないかっこ」の補足が続くときは、R2 で終えない(空白があってもなくても、半角でも全角でも、同じ読み方にする。今までどおり)
    if (k < n && OPEN.has(v[k]) && !digitsOnlyParen(v, k)) return false;
    while (k < n && (isSpace(v[k]) || DASH.has(v[k]))) k++;
    return k < n;
  };
  const feed = (c: string) => {
    if (head.length < 3) {
      head += halfDigit(c);
      if (head.length === 3 && rule && !plus && head[0] === "0") want = ELEVEN.has(head) ? 11 : 10;
    }
  };
  while (i < n) {
    const c = v[i];
    if (isDigit(c)) {
      digits++;
      feed(c);
      i++;
      end = i;
      if (cutHere(i)) return { end, stop: i, digits, cut: true };
    } else if (DASH.has(c) || isSpace(c)) {
      i++;
    } else if (OPEN.has(c)) {
      // 数字・ハイフン・空白だけのかっこは、番号の一部
      let j = i + 1;
      let inner = 0;
      const innerDigits: string[] = [];
      while (j < n && (isDigit(v[j]) || DASH.has(v[j]) || isSpace(v[j]))) {
        if (isDigit(v[j])) {
          inner++;
          if (head.length + innerDigits.length < 3) innerDigits.push(v[j]);
        }
        j++;
      }
      if (inner > 0 && j < n && CLOSE.has(v[j])) {
        for (const d of innerDigits) feed(d);
        digits += inner;
        i = j + 1;
        end = i;
        if (cutHere(i)) return { end, stop: i, digits, cut: true };
      } else {
        break; // 数字だけではないかっこ = 補足の始まり
      }
    } else {
      break;
    }
  }
  return { end, stop: i, digits, cut: false };
}

/** 先頭から読む(今までの読み方。R2 なし)。番号が読めなければ null */
function scanNumber(v: string): { end: number; stop: number; digits: number } | null {
  const r = scanFrom(v, 0, false);
  if (r.end < 0 || r.digits < 2) return null;
  return r;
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

/** 番号の読み方(R1〜R3)で選んだかたまり。start = 番号の最初の位置、via = 今までの読み方(先頭から)と違う決め方をしたとき true(R1 か R2) */
type Found = { start: number; end: number; stop: number; digits: number; via: boolean; cut: boolean };

/** v(先頭の空白なし)から、リンクに使う番号のかたまりを探す。無ければ null。1 回の走査で前へ進むだけ(読み終えた所へは戻らない)ので、長い入力でも遅くならない */
function findNumber(v: string): Found | null {
  const n = v.length;
  const head = scanFrom(v, 0, true);
  if (head.end >= 0 && head.digits >= 6) return { start: 0, end: head.end, stop: head.stop, digits: head.digits, via: head.cut, cut: head.cut };
  // R1: 先頭のかたまりの数字が 6 個に満たない(または読めない)。左から順に、数字が 6 個以上ある最初のかたまりを探す
  let pos = Math.max(head.stop, 1);
  while (pos < n) {
    const c = v[pos];
    if (isDigit(c) || c === "+" || c === "＋" || OPEN.has(c)) {
      const r = scanFrom(v, pos, true);
      if (r.end >= 0 && r.digits >= 6) return { start: pos, end: r.end, stop: r.stop, digits: r.digits, via: true, cut: r.cut };
      pos = Math.max(r.stop, pos + 1);
    } else pos++;
  }
  return null;
}

/** 番号のうしろに、番号として読めない文字(かっこの補足・「受付 10 時〜」・「/ 090-…」・「10時〜19時」など)が続くとき、番号の部分だけ(前後の空白なし)。
 *  番号の前に数字を含む言葉が付いているとき(「10時〜19時 03-…」)も、番号の部分だけ。「TEL 03-…」のように、前の言葉に数字が無く、うしろにも何も無いときは null。
 *  末尾がハイフン・空白だけ(「03-1234-5678-」)のときや、番号が読めないときは null(= 補足なし。今までどおり入力のまま) */
export function phoneNumberPart(raw: string): string | null {
  return phoneParts(raw)?.part ?? null;
}

type PhoneParts = { part: string; via: boolean };

function phoneParts(raw: string): PhoneParts | null {
  const v = raw.trimStart(); // 先頭の空白があっても「+」を番号の頭として読む
  const f = findNumber(v);
  if (f) {
    const part = v.slice(f.start, f.end).trim();
    // 番号のうしろに文字が続く、または前の言葉に数字がある(リンクの数字が変わる)ときだけ、番号の部分を返す
    if (f.stop < v.length || /[0-9０-９]/.test(v.slice(0, f.start))) return { part, via: f.via };
    return null;
  }
  // 数字が 6 個以上のかたまりが無い(「110(緊急)」など)。今までの読み方
  const num = scanNumber(v);
  if (!num) return null;
  return num.stop < v.length ? { part: v.slice(0, num.end).trim(), via: false } : null;
}

/** お店の電話から連絡手段(auto:tel)を作るときの「番号の部分」。数字が 6 個以上のかたまりが読めるときだけ(「TEL 03-…」の前の言葉は付けない)。読めなければ null */
export function phoneCallPart(raw: string): string | null {
  const v = raw.trimStart();
  const f = findNumber(v);
  return f ? v.slice(f.start, f.end).trim() : null;
}

/** 電話のリンク(tel:)に入れる文字。数字と「+」だけを残す(今までの取り出し方)。ただし番号のうしろに補足が続くときは、補足の中の数字を入れず、番号の部分だけにする
 *  (「03-1234-5678(受付 10 時〜)」→ 0312345678。補足の数字が混ざると、押したときに違う番号にかかる)。リンクを作る所は、すべてこの関数を使う。
 *  R1・R2 で決めた番号の部分は、全角の数字も半角にして取り出す(「０３−１２３４−５６７８　１０時〜」→ 0312345678)。今までの読み方のままの入力は、これまでどおり */
export function phoneDigits(v: string): string {
  const p = phoneParts(v);
  if (!p) return v.replace(/[^\d+]/g, "");
  return (p.via ? p.part.normalize("NFKC") : p.part).replace(/[^\d+]/g, "");
}

/** 電話の入力に、R2(決まった桁に達して空白で終える)で番号を途中で切る所があるとき true。補足の無い電話(telDigits が使える入力)を、入力のまま使うか、番号の部分だけにするかの見分けに使う */
export function phoneCutByLength(raw: string): boolean {
  return findNumber(raw.trimStart())?.cut === true;
}
