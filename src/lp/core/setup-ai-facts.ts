// かんたん開設の AI(P11b)の「事実の検査」。DB・AI・画面には触らない純関数。
// AI の答えは、そのまま信じない。数字・電話・住所は、渡した材料(貼り付け・選んだ投稿・店舗情報・メニュー)に書かれているものだけを通す。
//   事実の欄(SectionDef.factPaths): 値の中の数字の並びが、すべて材料にあること。電話らしい並びと住所らしい文字は、材料にそのまま(数字だけ比べて)あること
//   ふつうの文章の欄            : 材料に無い数字・電話らしい並び・住所らしい文字が 1 つでもあれば、使わない(見本の文のまま)
// 数字は、全角・半角、桁区切り(, ，)、漢数字(〇〜九・十・百・千・万)をそろえてから比べる。読み取れない書き方は「材料に無い」と数える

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

/**
 * 数字をそろえる。全角→半角(NFKC)・桁区切りを外す・「5千」「3万」・漢数字を数字にする。
 * strict = 1 文字だけの漢数字(一・二・十・百…)も数字にする(事実の欄と材料)。lenient = 2 文字以上の並びだけ(「十分」「一人ひとり」「千葉」の 1 文字を数字と読まない)
 */
export function normalizeFigures(raw: string, mode: "strict" | "lenient"): string {
  let s = raw.normalize("NFKC");
  // 桁区切り(5,500)
  while (/\d,\d/.test(s)) s = s.replace(/(\d),(\d)/g, "$1$2");
  s = s.replace(/(\d+)万/g, (_, d: string) => `${d}0000`).replace(/(\d+)千/g, (_, d: string) => `${d}000`);
  return s.replace(KANJI_RUN, (run) => {
    if (mode === "lenient" && run.length < 2) return run; // 「十分」「百貨店」「千葉」「万全」「一人」
    return kanjiRun(run) ?? UNREADABLE;
  });
}

// ---- 電話・住所らしい並び ----

const HYPHEN = "-‐‑–−ー";
const PHONE = new RegExp(`(?<![0-9])(?:\\(?0\\d{1,4}\\)?[${HYPHEN}\\s]?\\d{1,4}[${HYPHEN}\\s]\\d{3,4}|0\\d{9,10})(?![0-9])`, "g");
const PREFECTURES =
  "北海道|青森県|岩手県|宮城県|秋田県|山形県|福島県|茨城県|栃木県|群馬県|埼玉県|千葉県|東京都|神奈川県|新潟県|富山県|石川県|福井県|山梨県|長野県|岐阜県|静岡県|愛知県|三重県|滋賀県|京都府|大阪府|兵庫県|奈良県|和歌山県|鳥取県|島根県|岡山県|広島県|山口県|徳島県|香川県|愛媛県|高知県|福岡県|佐賀県|長崎県|熊本県|大分県|宮崎県|鹿児島県|沖縄県";
const ADDRESS = new RegExp(`(?:${PREFECTURES})[^\\s、。,\\n]{1,6}?[市区町村郡]|〒?\\d{3}-\\d{4}`, "g");

const digitsOnly = (s: string) => s.replace(/\D/g, "");
const squash = (s: string) => s.replace(/\s+/g, "");

/** 材料を、検査で使う形にしたもの */
export type MaterialIndex = {
  /** 数字の並び(桁区切りなどをそろえたあとの、連続する数字) */
  figures: ReadonlySet<string>;
  /** 電話らしい並び(数字だけにしたもの) */
  phones: ReadonlySet<string>;
  /** そろえたあとの全文(空白なし。住所の照合に使う) */
  flat: string;
};

export function indexMaterial(text: string): MaterialIndex {
  const norm = normalizeFigures(text, "strict");
  const phones = new Set<string>();
  for (const m of norm.matchAll(PHONE)) phones.add(digitsOnly(m[0]));
  return { figures: new Set(norm.match(/\d+/g) ?? []), phones, flat: squash(norm) };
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
  if (value.includes("◯")) return false;
  let norm = normalizeFigures(value, "strict");
  if (norm.includes(UNREADABLE)) return false;
  for (const m of norm.matchAll(PHONE)) if (!mat.phones.has(digitsOnly(m[0]))) return false;
  norm = norm.replace(PHONE, " ");
  for (const m of norm.matchAll(ADDRESS)) if (!mat.flat.includes(squash(m[0]))) return false;
  norm = norm.replace(new RegExp(ADDRESS.source, "g"), (m) => (/^〒?\d{3}-\d{4}$/.test(m) ? " " : m));
  return (norm.match(/\d+/g) ?? []).every((d) => mat.figures.has(d));
}

/** ふつうの文章の欄の値を使ってよいか: 材料に無い数字・電話らしい並び・住所らしい文字・「◯」が無いこと */
export function textAllowed(value: string, mat: MaterialIndex): boolean {
  if (value.includes("◯")) return false;
  const norm = normalizeFigures(value, "lenient");
  if (norm.includes(UNREADABLE)) return false;
  if (new RegExp(PHONE.source).test(norm) || new RegExp(ADDRESS.source).test(norm)) return false;
  return (norm.match(/\d+/g) ?? []).every((d) => mat.figures.has(d));
}
