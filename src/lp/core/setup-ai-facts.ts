// かんたん開設の AI(P11b)の「事実の検査」。DB・AI・画面には触らない純関数。
// AI の答えは、そのまま信じない。数字・電話・住所は、渡した材料(貼り付け・選んだ投稿・店舗情報・メニュー)に書かれているものだけを通す。
//   事実の欄(SectionDef.factPaths): 値の中の数字の並びが、すべて材料にあること。電話らしい並びと住所らしい文字は、材料にそのまま(数字だけ比べて)あること
//   ふつうの文章の欄            : 材料に無い数字・電話らしい並び・住所らしい文字が 1 つでもあれば、使わない(見本の文のまま)
// 数字は、全角・半角、桁区切り(, ，)、漢数字(〇〜九・十・百・千・万)をそろえてから比べる。読み取れない書き方は「材料に無い」と数える
// ふつうの文章の欄でも、数える言葉(人・名・回・年…)がすぐ後ろに付く 1 文字の漢数字(「五人」「創業十年」)は数として比べる。「十分」「一番」「一人ひとり」のような言い回しは数にしない(NOT_FIGURE_PHRASES)
// 住所は、都道府県から番地まで、ひと続きで材料にあるときだけ通す(市区が同じで町名だけ違う住所は通さない)。渡した投稿の番号(「投稿 3」)は、材料ではない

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
// 住所: 都道府県から、市区町村郡を挟んで、町名・番地まで(空白・読点・句点・改行で切れる)。郵便番号は別に照らす
const ADDRESS = new RegExp(`(?:${PREFECTURES})[^\\s、。,，\\n]{1,6}?[市区町村郡][^\\s、。,，\\n]{0,40}|〒?\\d{3}-\\d{4}`, "g");

const digitsOnly = (s: string) => s.replace(/\D/g, "");
const squash = (s: string) => s.replace(/\s+/g, "");
/** 住所の照合用: 空白を除き、ハイフンの種類をそろえる(全角・半角は NFKC でそろえたあと) */
const addressKey = (s: string) => squash(s).replace(new RegExp(`[${HYPHEN}]`, "g"), "-");
/** 渡した投稿の番号を文に書いたもの(「投稿 3」)。番号は材料ではない。材料の文章にそのまま書かれているときだけ通す */
const POST_NUMBER = /投稿\s*[0-9一二三四五六七八九十]+/g;
export const mentionsPostNumber = (value: string, mat: MaterialIndex): boolean => [...value.normalize("NFKC").matchAll(POST_NUMBER)].some((m) => !mat.flat.includes(addressKey(m[0])));

/** 住所が、材料の中にそのまま(番地の途中で切れずに)あるか。「神南1-2」は「神南1-2-3」の一部としては通さない */
const addressInFlat = (flat: string, key: string): boolean => {
  for (let from = flat.indexOf(key); from !== -1; from = flat.indexOf(key, from + 1)) {
    const endsInNumber = /[0-9]$/.test(key);
    if ((!endsInNumber || !/[0-9-]/.test(flat[from + key.length] ?? "")) && !/[0-9]/.test(flat[from - 1] ?? "")) return true;
  }
  return false;
};

/** 材料を、検査で使う形にしたもの */
export type MaterialIndex = {
  /** 数字の並び(桁区切りなどをそろえたあとの、連続する数字) */
  figures: ReadonlySet<string>;
  /** 電話らしい並び(数字だけにしたもの) */
  phones: ReadonlySet<string>;
  /** そろえたあとの全文(空白なし・ハイフンをそろえたもの。住所・「投稿 3」の照合に使う) */
  flat: string;
};

export function indexMaterial(text: string): MaterialIndex {
  const norm = normalizeFigures(text, "strict");
  const phones = new Set<string>();
  for (const m of norm.matchAll(PHONE)) phones.add(digitsOnly(m[0]));
  return { figures: new Set(norm.match(/\d+/g) ?? []), phones, flat: addressKey(norm) };
}

/** 場所を指す「電話らしい並び」「住所らしい文字」が 1 つでもあるか(ふつうの文章の欄には入れない) */
export function hasPhoneOrAddress(value: string): boolean {
  const norm = normalizeFigures(value, "lenient");
  return new RegExp(PHONE.source).test(norm) || new RegExp(ADDRESS.source).test(norm);
}

/** AI が返した文字の検査。HTML のタグは落とし、前後の空白を除く */
export function cleanAnswerText(v: string, max: number): string {
  return Array.from(v.replace(/<[^>]*>/g, "").trim()).slice(0, max).join("");
}

/** 事実の欄の値が、材料にあるか。空の文字は常に通る(空は「作らない」ということ) */
export function factInMaterial(value: string, mat: MaterialIndex): boolean {
  if (!value.trim()) return true;
  if (value.includes("◯") || mentionsPostNumber(value, mat)) return false;
  let norm = normalizeFigures(value, "strict");
  if (norm.includes(UNREADABLE)) return false;
  for (const m of norm.matchAll(PHONE)) if (!mat.phones.has(digitsOnly(m[0]))) return false;
  norm = norm.replace(PHONE, " ");
  // 住所は、都道府県から番地まで(町名も)ひと続きで、材料にそのまま含まれるときだけ通す
  for (const m of norm.matchAll(ADDRESS)) if (!addressInFlat(mat.flat, addressKey(m[0]))) return false;
  norm = norm.replace(new RegExp(ADDRESS.source, "g"), (m) => (/^〒?\d{3}-\d{4}$/.test(m) ? " " : m));
  return (norm.match(/\d+/g) ?? []).every((d) => mat.figures.has(d));
}

/** ふつうの文章の欄の値を使ってよいか: 材料に無い数字・電話らしい並び・住所らしい文字・「◯」が無いこと */
export function textAllowed(value: string, mat: MaterialIndex): boolean {
  if (value.includes("◯") || mentionsPostNumber(value, mat)) return false;
  const norm = normalizeFigures(value, "lenient");
  if (norm.includes(UNREADABLE)) return false;
  if (new RegExp(PHONE.source).test(norm) || new RegExp(ADDRESS.source).test(norm)) return false;
  return (norm.match(/\d+/g) ?? []).every((d) => mat.figures.has(d));
}
