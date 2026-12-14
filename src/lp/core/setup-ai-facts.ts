// かんたん開設の AI(P11b)の「事実の検査」。DB・AI・画面には触らない純関数。
// AI の答えは、そのまま信じない。数字・電話・住所は、渡した材料(貼り付け・選んだ投稿・店舗情報・メニュー)に書かれているものだけを通す。
//   事実の欄(SectionDef.factPaths): 値の中の数字の並びが、すべて材料にあること。電話らしい並びと住所らしい文字は、材料にそのまま(数字だけ比べて)あること
//   ふつうの文章の欄            : 材料に無い数字・電話らしい並び・住所らしい文字が 1 つでもあれば、使わない(見本の文のまま)
// 数字は、全角・半角、桁区切り(, ，)、漢数字(〇〜九・十・百・千・万)をそろえてから比べる。読み取れない書き方は「材料に無い」と数える
// ふつうの文章の欄でも、数える言葉(人・名・回・年…)がすぐ後ろに付く 1 文字の漢数字(「五人」「創業十年」)は数として比べる。「十分」「一番」「一人ひとり」のような言い回しは数にしない(NOT_FIGURE_PHRASES)
// 数字には「印」(すぐ前の「¥」、すぐ後ろの数える言葉)があるものがある。答えの数字に印があるときは、材料に「同じ数字で、同じ意味の印つき」か「同じ数字で、印なし」があること(「4 種類」の 4 を、「¥4」の裏づけにしない)。
// 答えが「お金」の印のときは、材料の印なしのうち、つながった数字(番地 1-2-3・時刻 10:00・日付 4/1・電話・小数)は数えない。価格の欄(SectionDef.moneyPaths)では、印のない数字もお金として見る。通さないものを増やすだけで、通るものは増やさない
// 住所は、都道府県から値の終わりまでを、空白だけを除いて 1 つの候補にし、その全体が材料の 1 つの項目の中にあるときだけ通す(途中の区切り・記号では切らない。町名だけ違う住所・空白や区切りで切って町名を抜かした住所は通さない)。
// 項目 = 貼った文・投稿 1 件・店名・電話・住所・営業時間・メニュー 1 件。項目をまたいでは照らさない。「番地の続きがあるか」は、項目の元の文字で見る。渡した投稿の番号(「投稿 3」)は、材料ではない

/** 読み取れない漢数字の目印(どの材料にも無い) */
const UNREADABLE = "";
const KANJI_DIGIT: Record<string, number> = { 〇: 0, 零: 0, 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 };
const KANJI_UNIT: Record<string, number> = { 十: 10, 百: 100, 千: 1000 };
const KANJI_RUN = /[〇零一二三四五六七八九十百千万]+/g;

/** 漢数字の並び 1 つを、数字の文字にする。読めなければ null */
function kanjiRun(run: string): string | null {
  if (![...run].some((c) => c in KANJI_UNIT || c === "万")) {
    // 位取りなし(二〇二四・五): 数字をそのまま並べる
    return [...run].map((c) => String(KANJI_DIGIT[c])).join("");
  }
  let total = 0;
  let section = 0;
  let num: number | null = null;
  let lastUnit = 10_000;
  let manDone = false;
  for (const c of run) {
    if (c in KANJI_DIGIT) {
      if (num !== null) return null;
      num = KANJI_DIGIT[c];
    } else if (c in KANJI_UNIT) {
      const u = KANJI_UNIT[c];
      if (u >= lastUnit) return null;
      section += (num ?? 1) * u;
      num = null;
      lastUnit = u;
    } else {
      // 万
      if (manDone) return null;
      const part = section + (num ?? 0);
      total += (part || 1) * 10_000;
      section = 0;
      num = null;
      lastUnit = 10_000;
      manDone = true;
    }
  }
  return String(total + section + (num ?? 0));
}

/** 1 文字の漢数字のすぐ後ろに付いていたら「数」と読む、数える言葉(迷うものは数として扱う。材料に無ければ、その欄は見本の文に戻るだけ) */
export const FIGURE_COUNTERS = ["人", "名", "回", "年", "か月", "ヶ月", "ヵ月", "カ月", "日", "時間", "分", "円", "件", "席", "台", "店", "種類", "周年", "割", "倍", "歳", "才", "個", "枚", "本", "杯", "品", "点", "組", "階", "つ", "度", "週", "秒"] as const;
const COUNTER_AFTER = new RegExp(`^(?:${[...FIGURE_COUNTERS].sort((a, b) => b.length - a.length).join("|")})`);
const COUNTER_CAPTURE = new RegExp(`^(${[...FIGURE_COUNTERS].sort((a, b) => b.length - a.length).join("|")})`);
/**
 * 数にしない言い回し(1 文字の漢数字が入っていても、数として比べない)。テストで固定する。
 * 「十分」は、「二時十分」のように時・数字のすぐ後ろに付くときだけ数(10 分)として読む
 */
export const NOT_FIGURE_PHRASES: readonly RegExp[] = [/(?<![0-9時])十分/g, /一人ひとり|一人一人|一つ一つ|一品一品|一件一件|一点一点|一枚一枚|一番|千葉|万全|百貨店|一緒/g];

/** 文の中で、数にしない言い回しが占めている範囲 */
function phraseSpans(s: string): [number, number][] {
  const spans: [number, number][] = [];
  for (const re of NOT_FIGURE_PHRASES) for (const m of s.matchAll(new RegExp(re.source, "g"))) spans.push([m.index, m.index + m[0].length]);
  return spans;
}

/**
 * 数字をそろえる。全角→半角(NFKC)・桁区切りを外す・「5千」「3万」・漢数字を数字にする。
 * strict = 1 文字だけの漢数字(一・二・十・百…)も数字にする(事実の欄と材料)。
 * lenient = 2 文字以上の並びは数字にする。1 文字の漢数字は、すぐ後ろに数える言葉(人・名・回・年…)が付くときだけ数字にする
 * (「千葉」「十分」「一番」「一人ひとり」など、数にしない言い回しは、そのまま)
 */
export function normalizeFigures(raw: string, mode: "strict" | "lenient"): string {
  let s = raw.normalize("NFKC");
  // 桁区切り(5,500)
  while (/\d,\d/.test(s)) s = s.replace(/(\d),(\d)/g, "$1$2");
  s = s.replace(/(\d+)万/g, (_, d: string) => `${d}0000`).replace(/(\d+)千/g, (_, d: string) => `${d}000`);
  const spans = mode === "lenient" ? phraseSpans(s) : [];
  return s.replace(KANJI_RUN, (run: string, offset: number, whole: string) => {
    if (mode === "lenient" && run.length < 2) {
      if (spans.some(([a, b]) => offset >= a && offset < b)) return run;
      if (!COUNTER_AFTER.test(whole.slice(offset + run.length))) return run;
    }
    return kanjiRun(run) ?? UNREADABLE;
  });
}

// ---- 電話・住所らしい並び ----

const HYPHEN = "-‐‑–−ー";
const PHONE = new RegExp(`(?<![0-9])(?:\\(?0\\d{1,4}\\)?[${HYPHEN}\\s]?\\d{1,4}[${HYPHEN}\\s]\\d{3,4}|0\\d{9,10})(?![0-9])`, "g");
const PREFECTURES =
  "北海道|青森県|岩手県|宮城県|秋田県|山形県|福島県|茨城県|栃木県|群馬県|埼玉県|千葉県|東京都|神奈川県|新潟県|富山県|石川県|福井県|山梨県|長野県|岐阜県|静岡県|愛知県|三重県|滋賀県|京都府|大阪府|兵庫県|奈良県|和歌山県|鳥取県|島根県|岡山県|広島県|山口県|徳島県|香川県|愛媛県|高知県|福岡県|佐賀県|長崎県|熊本県|大分県|宮崎県|鹿児島県|沖縄県";
// 住所の候補: 都道府県の名前から値の終わりまでの 1 本(空白は除く。途中の区切り・記号は、ふつうの文字として含めて切らない)。
// 都道府県のあと 6 文字以内(記号は数えない)に市区町村郡があるものだけ。郵便番号は別に照らす
// 都道府県の名前は、事実の欄で漢数字を数字にそろえたあとの形(「千葉県」→「1000葉県」、「三重県」→「3重県」)でも見つける
const PREFECTURE_NAMES = [...new Set(PREFECTURES.split("|").flatMap((p) => [p, normalizeFigures(p, "strict")]))];
const PREFECTURE_ANY = new RegExp(PREFECTURE_NAMES.join("|"), "g");
const SYMBOLS = /[\p{P}\p{S}]/gu;
const NEAR_TOWN = /^[^]{1,6}?[市区町村郡]/;
const POSTAL_CODE = /〒?\d{3}-\d{4}/g;
/** 住所の候補の長さの上限(空白を除いて)。これより長い候補は通さない */
export const ADDRESS_MAX = 60;

const digitsOnly = (s: string) => s.replace(/\D/g, "");
const squash = (s: string) => s.replace(/\s+/g, "");
/** 住所の照合用: 空白を除き、ハイフンの種類をそろえる(全角・半角は NFKC でそろえたあと) */
const addressKey = (s: string) => squash(s).replace(new RegExp(`[${HYPHEN}]`, "g"), "-");
/** 渡した投稿の番号を文に書いたもの(「投稿 3」)。番号は材料ではない。材料の文章にそのまま書かれているときだけ通す */
const POST_NUMBER = /投稿\s*[0-9一二三四五六七八九十]+/g;
export const mentionsPostNumber = (value: string, mat: MaterialIndex): boolean => [...value.normalize("NFKC").matchAll(POST_NUMBER)].some((m) => !mat.flat.includes(addressKey(m[0])));

/** 数字をそろえたあとの文から、住所らしい候補を取り出す(空白は除く。ハイフンの種類はそろえる)。都道府県の候補は、最初に当てはまる名前から値の終わりまでの 1 本 */
function addressCandidates(norm: string): string[] {
  const out: string[] = [];
  const key = addressKey(norm);
  for (const m of key.matchAll(PREFECTURE_ANY)) {
    const rest = key.slice(m.index + m[0].length);
    if (NEAR_TOWN.test(rest) || NEAR_TOWN.test(rest.replace(SYMBOLS, ""))) {
      out.push(key.slice(m.index));
      break;
    }
  }
  for (const m of key.matchAll(POSTAL_CODE)) out.push(m[0]);
  return out;
}

/** 材料の項目 1 つ。squashed は空白を除いたもの、at[i] は squashed の i 文字目が norm の何文字目か */
type MaterialItem = { norm: string; squashed: string; at: readonly number[] };

function materialItem(text: string): MaterialItem {
  const norm = normalizeFigures(text, "strict");
  const at: number[] = [];
  let squashed = "";
  for (let i = 0; i < norm.length; i++) {
    if (/\s/.test(norm[i])) continue;
    squashed += HYPHEN.includes(norm[i]) ? "-" : norm[i];
    at.push(i);
  }
  return { norm, squashed, at };
}

/**
 * 住所の候補が、材料の 1 つの項目の中にそのまま(番地の途中で切れずに)あるか。空白の有り無しの違いは許す。
 * 「神南1-2」は「神南1-2-3」の一部としては通さない: 候補が数字で終わるとき、項目の元の文字で、すぐ後ろが数字かハイフンなら通さない
 * (空白・改行・項目の終わり・ほかの文字なら、続きは無い)。数字で始まる候補(郵便番号)の前側も同じ
 */
function addressInItems(items: readonly MaterialItem[], key: string): boolean {
  const endsInNumber = /[0-9]$/.test(key);
  const startsWithNumber = /^[0-9]/.test(key);
  for (const it of items) {
    for (let from = it.squashed.indexOf(key); from !== -1; from = it.squashed.indexOf(key, from + 1)) {
      const first = it.at[from];
      const last = it.at[from + key.length - 1];
      const after = it.norm[last + 1] ?? "";
      const before = first > 0 ? it.norm[first - 1] : "";
      if (endsInNumber && new RegExp(`[0-9${HYPHEN}]`).test(after)) continue;
      if (startsWithNumber && /[0-9]/.test(before)) continue;
      return true;
    }
  }
  return false;
}

// ---- 数字の印(意味) ----

const MONEY = "お金";
/** 同じ意味の印(「円」と「¥」はお金、「人」と「名」、「か月・ヶ月・ヵ月・カ月」、「歳」と「才」)。ほかは言葉ごとに別の意味 */
const COUNTER_MEANING: Readonly<Record<string, string>> = { 円: MONEY, 名: "人", ヶ月: "か月", ヵ月: "か月", カ月: "か月", 才: "歳" };
const meaningOf = (counter: string): string => COUNTER_MEANING[counter] ?? counter;
const BLANK = /[^\S\r\n]/;
const LINK_CHARS = `${HYPHEN}:/.`;
const isDigit = (c: string | undefined): boolean => c !== undefined && c >= "0" && c <= "9";

/** 文の中の数字の並び 1 つと、その印。meanings = すぐ前の「¥」・すぐ後ろの数える言葉の意味(同じ行の空白は飛ばす)/ connected = すぐ隣が - : / . で、その向こうが数字 */
type FigureMark = { digits: string; meanings: readonly string[]; connected: boolean };

/** 数字をそろえたあとの文から、数字の並びごとの印を取り出す(全角の「￥」は、そろえたあとは「¥」) */
function figureMarks(norm: string): FigureMark[] {
  const out: FigureMark[] = [];
  for (const m of norm.matchAll(/[0-9]+/g)) {
    const start = m.index;
    const end = start + m[0].length;
    const meanings = new Set<string>();
    let b = start;
    while (b > 0 && BLANK.test(norm[b - 1])) b--;
    if (b > 0 && (norm[b - 1] === "¥" || norm[b - 1] === "￥")) meanings.add(MONEY);
    let a = end;
    while (a < norm.length && BLANK.test(norm[a])) a++;
    const counter = COUNTER_CAPTURE.exec(norm.slice(a, a + 2));
    if (counter) meanings.add(meaningOf(counter[1]));
    const connected = (start >= 2 && LINK_CHARS.includes(norm[start - 1]) && isDigit(norm[start - 2])) || (end + 1 < norm.length && LINK_CHARS.includes(norm[end]) && isDigit(norm[end + 1]));
    out.push({ digits: m[0], meanings: [...meanings], connected });
  }
  return out;
}

/** 材料の、同じ数字の並びの印をまとめたもの。plain = 印なしで、つながっていない所がある / linked = 印なしで、つながった所がある / meanings = 印の意味(どこかにあるもの) */
type FigureKind = { plain: boolean; linked: boolean; meanings: ReadonlySet<string> };

function figureKinds(norm: string): ReadonlyMap<string, FigureKind> {
  const acc = new Map<string, { plain: boolean; linked: boolean; meanings: Set<string> }>();
  for (const f of figureMarks(norm)) {
    const k = acc.get(f.digits) ?? acc.set(f.digits, { plain: false, linked: false, meanings: new Set() }).get(f.digits)!;
    for (const x of f.meanings) k.meanings.add(x);
    if (!f.meanings.length) {
      if (f.connected) k.linked = true;
      else k.plain = true;
    }
  }
  return acc;
}

/**
 * 答えの数字の印が、材料の数字の意味と合うか(材料に同じ数字の並びがあることは、別に見る)。通さないものを増やすだけ。
 * 答えの数字に印があるとき: 材料に「同じ数字・同じ意味の印つき」か「同じ数字・印なし」があること。
 * ただし、答えの印が「お金」のときは、材料の印なしのうち、つながった数字(番地・時刻・日付・電話・小数)は数えない。
 * 印が無いときは何も足さない。例外は価格の欄(money = true): 印が無く、つながってもいない数字は、お金として同じに見る
 */
function figureMeaningsOk(norm: string, mat: MaterialIndex, money: boolean): boolean {
  for (const f of figureMarks(norm)) {
    const need = f.meanings.length ? f.meanings : money && !f.connected ? [MONEY] : [];
    if (!need.length) continue;
    const kind = mat.kinds.get(f.digits);
    if (!kind) return false;
    for (const meaning of need) {
      if (kind.meanings.has(meaning) || kind.plain || (meaning !== MONEY && kind.linked)) continue;
      return false;
    }
  }
  return true;
}

/** 材料を、検査で使う形にしたもの */
export type MaterialIndex = {
  /** 数字の並び(桁区切りなどをそろえたあとの、連続する数字) */
  figures: ReadonlySet<string>;
  /** 数字の並びごとの印(「¥」・数える言葉・つながった数字)。意味の照合に使う */
  kinds: ReadonlyMap<string, FigureKind>;
  /** 電話らしい並び(数字だけにしたもの) */
  phones: ReadonlySet<string>;
  /** そろえたあとの全文(空白なし・ハイフンをそろえたもの。「投稿 3」の照合に使う) */
  flat: string;
  /** 材料の項目ごと(住所の照合に使う。項目をまたいで照らさない) */
  items: readonly MaterialItem[];
};

/** 材料を検査用にする。項目ごとの文字の並び(項目をまたいで住所を照らさないため)か、1 つの文章 */
export function indexMaterial(source: string | readonly string[]): MaterialIndex {
  const parts = typeof source === "string" ? [source] : source;
  const text = parts.join("\n");
  const norm = normalizeFigures(text, "strict");
  const phones = new Set<string>();
  for (const m of norm.matchAll(PHONE)) phones.add(digitsOnly(m[0]));
  return { figures: new Set(norm.match(/\d+/g) ?? []), kinds: figureKinds(norm), phones, flat: addressKey(norm), items: parts.map(materialItem) };
}

/** 場所を指す「電話らしい並び」「住所らしい文字」が 1 つでもあるか(ふつうの文章の欄には入れない) */
export function hasPhoneOrAddress(value: string): boolean {
  const norm = normalizeFigures(value, "lenient");
  return new RegExp(PHONE.source).test(norm) || addressCandidates(norm).length > 0;
}

/** AI が返した文字の検査。HTML のタグは落とし、前後の空白を除く */
export function cleanAnswerText(v: string, max: number): string {
  return Array.from(v.replace(/<[^>]*>/g, "").trim()).slice(0, max).join("");
}

/**
 * 事実の欄の値が、材料にあるか。空の文字は常に通る(空は「作らない」ということ)。
 * opts.money = 価格の欄(SectionDef.moneyPaths): 印のない数字も、お金として材料と照らす
 */
export function factInMaterial(value: string, mat: MaterialIndex, opts: { money?: boolean } = {}): boolean {
  if (!value.trim()) return true;
  if (value.includes("◯") || mentionsPostNumber(value, mat)) return false;
  let norm = normalizeFigures(value, "strict");
  if (norm.includes(UNREADABLE)) return false;
  for (const m of norm.matchAll(PHONE)) if (!mat.phones.has(digitsOnly(m[0]))) return false;
  norm = norm.replace(PHONE, " ");
  // 住所は、都道府県から値の終わりまで(町名も、途中の区切りも)ひと続きで、材料の 1 つの項目にそのまま含まれるときだけ通す(長すぎる候補は通さない)
  for (const key of addressCandidates(norm)) if (key.length > ADDRESS_MAX || !addressInItems(mat.items, key)) return false;
  return (norm.match(/\d+/g) ?? []).every((d) => mat.figures.has(d)) && figureMeaningsOk(norm, mat, opts.money === true);
}

/** ふつうの文章の欄の値を使ってよいか: 材料に無い数字・電話らしい並び・住所らしい文字・「◯」が無いこと */
export function textAllowed(value: string, mat: MaterialIndex): boolean {
  if (value.includes("◯") || mentionsPostNumber(value, mat)) return false;
  const norm = normalizeFigures(value, "lenient");
  if (norm.includes(UNREADABLE)) return false;
  if (new RegExp(PHONE.source).test(norm) || addressCandidates(norm).length > 0) return false;
  return (norm.match(/\d+/g) ?? []).every((d) => mat.figures.has(d)) && figureMeaningsOk(norm, mat, false);
}
