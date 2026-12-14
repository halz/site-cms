// 文章の中の「太字」と「リンク」(デザイン仕様 3.6)。DB・画面に触らない純粋な関数。
//
// 保存値は、ふつうの文字列に 2 種類の軽い記号だけを許す(型・保存の形・AI の答えの形は変えない)。
//   太字     **太字にする文字**
//   リンク   [表示する文字](行き先)      リンクの中の太字は可: [**表示する文字**](行き先)。太字の中のリンクは不可
//   記号     \* \[ \] \\            (記号そのものを書くとき。「\」の次が \ * [ ] 以外なら、ただの「\」)
// HTML はそのまま保存も表示もしない。描く側はここで作ったノード(文字・太字・リンク)だけを描く(dangerouslySetInnerHTML を使わない)。
//
// 読み方の決まり(失敗しない。迷ったら「ただの文字」):
//   - 閉じていない記号・空の太字(****)・空のリンク・対にならない [ ] はただの文字。
//   - 太字の中身・リンクの表示は、前後が空白の文字・改行をまたぐものは記号にしない(「2 ** 3 ** 4」のような偶然の並びを太字にしない)。
//   - リンクの行き先は safeHref を通ったものだけ。通らないとき(javascript: ほか)は、リンクにせず表示する文字だけを出す。
//     ただし、行き先が「行き先らしい形」でないとき(「[注](備考)」「[昼](11:30-14:00)」「[x](foo/bar)」など。形は looksLikeHref)は、
//     リンクを書こうとしたのではなく、たまたま同じ並びの文字と読む。記号にせず、書いた字をそのまま残す。「[」から、リンクの形が終わる「)」まで(その範囲)を、ひとまとまりの文字として読み、
//     範囲の中ではリンクを作らない(「[x](foo[押す](https://evil.example))」の「押す」もリンクにならない)。範囲の中の太字と「\」は読むが、範囲の外へはまたがない。
//     範囲のすぐ後ろから、読み続ける。新しくリンクになる字は 1 つも無い。
//   - 太字もリンクも使っていない文章は、読み替えを一切しない(「\*」も、そのまま 2 文字)。保存済みの文章の見え方を変えないため。
//   - 太字かリンクが 1 つでもある文章では、「\」の次の \ * [ ] は、その 1 文字として読む。
// 文字数の上限(textLimit)は、記号を含めた保存値の長さで数える(上限の仕組みは変えない)。

/** 1 文字(UTF-16 の 1 単位)と、その装飾。a・b = 保存値の中での範囲 [a, b)(記号を含む) */
export type RChar = { ch: string; a: number; b: number; bold: boolean; href: string | null };

export type RichText = { t: "text"; s: string };
export type RichBold = { t: "bold"; s: string };
export type RichLink = { t: "link"; href: string; external: boolean; c: (RichText | RichBold)[] };
export type RichNode = RichText | RichBold | RichLink;

/** リンクの行き先の長さの上限 */
export const RICH_HREF_MAX = 500;

const SPECIAL = "\\*[]";
const isEsc = (v: string, i: number, to: number) => v[i] === "\\" && i + 1 < to && SPECIAL.includes(v[i + 1]);
const EDGE_SPACE = /^\s|\s$/;

// ---------------------------------------------------------------- 行き先

export type SafeHref = { href: string; external: boolean; kind: "web" | "site" | "anchor" | "tel" | "mailto" | "page" };

/** このサイトのページへのリンク "page:<ページの ID>"(site.ts の parsePageRef と同じ形)。保存値はこの形で持ち、表示のときに URL へ直す(resolvePageLinks) */
const PAGE_HREF_RE = /^page:([1-9]\d{0,9})$/;
/** "page:12" → 12。形が違えば null */
export function pageHrefId(href: string): number | null {
  const m = PAGE_HREF_RE.exec(href);
  return m ? Number(m[1]) : null;
}

/**
 * リンクの行き先として使える形か。使えるのは次だけ(長さ ≤ 500。空白・制御文字・「(」「)」「\」「<」「>」「"」を含まない):
 *   https:// / http://(外部。新しいタブで開く)/ 「/」で始まるこのサイトの中の道(/menu・/。「//」は外部なので不可)/ このサイトのページ(page:<ID>)/
 *   ページ内の「#」/ tel:(数字・+・- だけ)/ mailto:(メールアドレス)
 * それ以外(javascript: data: vbscript: file: ほか)は null
 */
export function safeHref(raw: string): SafeHref | null {
  const h = raw;
  if (!h || h.length > RICH_HREF_MAX) return null;
  if (/[\s\u0000-\u001f\u007f-\u009f"<>()\\]/.test(h)) return null;
  if (/^https?:\/\/[^/?#]/i.test(h)) {
    try {
      const u = new URL(h);
      if ((u.protocol !== "https:" && u.protocol !== "http:") || !u.hostname) return null;
    } catch {
      return null;
    }
    return { href: h, external: true, kind: "web" };
  }
  if (/^https?:/i.test(h) || h.startsWith("//")) return null;
  if (pageHrefId(h) !== null) return { href: h, external: false, kind: "page" };
  if (h.startsWith("/")) return { href: h, external: false, kind: "site" };
  if (h.startsWith("#")) return /^#[A-Za-z0-9_\-.:]+$/.test(h) ? { href: h, external: false, kind: "anchor" } : null;
  if (/^tel:/i.test(h)) return /^tel:\+?[0-9][0-9-]*$/i.test(h) ? { href: h, external: false, kind: "tel" } : null;
  if (/^mailto:/i.test(h)) return /^mailto:[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$/i.test(h) ? { href: h, external: false, kind: "mailto" } : null;
  return null;
}

/**
 * 「[表示](行き先)」の行き先が、リンクを書こうとした形か。英字 2 字以上 +「:」で始まる(javascript: data: http: tel: page: ほか)・「/」で始まる(「//」も)・「#」で始まる。
 * これに当たるのに safeHref を通らないものは、リンクにせず表示の字だけを出す(使えない行き先のリンクは字だけ出す、という決まり)。当たらないもの(備考・税込・1・11:30-14:00・foo/bar・www.example.com)は、ただの文字
 */
function looksLikeHref(url: string): boolean {
  return /^[A-Za-z][A-Za-z0-9+.\-]+:/.test(url) || url.startsWith("/") || url.startsWith("#");
}

// ---------------------------------------------------------------- 読む(保存値 → 1 文字ずつの装飾)

/** 保存値を、見える文字 1 つずつの装飾にする。markup = 太字かリンクの記号が 1 つでもあったか(無ければ、読み替えをせず、文字をそのまま返す) */
export function richChars(v: string): { chars: RChar[]; markup: boolean } {
  const chars: RChar[] = [];
  let markup = false;
  const push = (ch: string, a: number, b: number, bold: boolean, href: string | null) => chars.push({ ch, a, b, bold, href });

  // 閉じの「**」(エスケープを飛ばす。改行をまたがない)。無ければ -1
  const findClose = (from: number, to: number) => {
    for (let j = from; j < to; ) {
      if (v[j] === "\n") return -1;
      if (isEsc(v, j, to)) j += 2;
      else if (v[j] === "*" && v[j + 1] === "*" && j + 1 < to) return j;
      else j++;
    }
    return -1;
  };
  // 「[表示](行き先)」の形か。表示の終わり(])・行き先の終わり())の位置。形でなければ null
  const matchLink = (i: number, to: number) => {
    let j = i + 1;
    for (; j < to; ) {
      if (v[j] === "\n" || v[j] === "[") return null;
      if (isEsc(v, j, to)) j += 2;
      else if (v[j] === "]") break;
      else j++;
    }
    if (j >= to || j === i + 1 || v[j + 1] !== "(" || j + 1 >= to) return null;
    let k = j + 2;
    while (k < to && v[k] !== ")" && !/\s/.test(v[k])) k++;
    if (k >= to || v[k] !== ")" || k === j + 2) return null;
    return { labelEnd: j, url: v.slice(j + 2, k), end: k + 1 };
  };

  const seg = (from: number, to: number, bold: boolean, href: string | null, allowLink: boolean, allowBold: boolean) => {
    let i = from;
    while (i < to) {
      const c = v[i];
      if (isEsc(v, i, to)) {
        push(v[i + 1], i, i + 2, bold, href);
        i += 2;
        continue;
      }
      if (allowBold && c === "*" && v[i + 1] === "*" && i + 1 < to) {
        const close = findClose(i + 2, to);
        if (close > i + 2 && !EDGE_SPACE.test(v.slice(i + 2, close))) {
          markup = true;
          seg(i + 2, close, true, href, false, false);
          i = close + 2;
          continue;
        }
      }
      if (allowLink && c === "[") {
        const l = matchLink(i, to);
        // 行き先が使える形、または「行き先らしい形」のとき(リンクを書こうとしたと読む)だけ記号にする。それ以外は、下でただの文字として出す
        const safe = l ? safeHref(l.url) : null;
        if (l && (safe || looksLikeHref(l.url))) {
          markup = true;
          // 使えない行き先は、リンクにせず表示する文字だけを出す
          seg(i + 1, l.labelEnd, bold, safe?.href ?? null, false, true);
          i = l.end;
          continue;
        }
        if (l) {
          // 字のままの形: 「[」から「)」まで(l.end)をひとまとまりの文字として読む。範囲の中ではリンクを作らない(行き先の所の「[」を、新しいリンクとして読み直さない)。
          // 範囲の中の太字と「\」は読むが、範囲の外へはまたがない。範囲のすぐ後ろ(l.end)から、一番外の読み方を続ける。この形だけでは markup を true にしない
          push(c, i, i + 1, bold, href);
          seg(i + 1, l.end, bold, href, false, true);
          i = l.end;
          continue;
        }
      }
      push(c, i, i + 1, bold, href);
      i++;
    }
  };
  seg(0, v.length, false, null, true, true);
  if (markup) return { chars, markup };
  // 記号が無い文章は、読み替えをしない(「\*」も 2 文字のまま)
  return { chars: Array.from({ length: v.length }, (_, i) => ({ ch: v[i], a: i, b: i + 1, bold: false, href: null })), markup: false };
}

// ---------------------------------------------------------------- まとめる(1 文字ずつ → ノード)

const isSpace = (ch: string) => /\s/.test(ch);

/** 1 文字ずつの装飾を、ノード(文字・太字・リンク)にまとめる。同じ行き先が続くものは 1 つのリンク。太字の前後の空白は太字から外す。改行は記号をまたがない */
export function groupChars(chars: readonly RChar[]): RichNode[] {
  const out: RichNode[] = [];
  const pushText = (list: (RichText | RichBold)[], s: string) => {
    if (!s) return;
    const last = list[list.length - 1];
    if (last && last.t === "text") last.s += s;
    else list.push({ t: "text", s });
  };
  // 太字の連なり(同じリンクの中・外)を、文字と太字にする
  const inlines = (run: readonly RChar[]): (RichText | RichBold)[] => {
    const list: (RichText | RichBold)[] = [];
    let i = 0;
    while (i < run.length) {
      if (!run[i].bold) {
        let j = i;
        let s = "";
        while (j < run.length && !run[j].bold) s += run[j++].ch;
        pushText(list, s);
        i = j;
        continue;
      }
      let j = i;
      while (j < run.length && run[j].bold) j++;
      let a = i;
      let b = j;
      while (a < b && isSpace(run[a].ch)) a++;
      while (b > a && isSpace(run[b - 1].ch)) b--;
      pushText(list, run.slice(i, a).map((c) => c.ch).join(""));
      if (b > a) list.push({ t: "bold", s: run.slice(a, b).map((c) => c.ch).join("") });
      pushText(list, run.slice(b, j).map((c) => c.ch).join(""));
      i = j;
    }
    return list;
  };
  let i = 0;
  while (i < chars.length) {
    const c = chars[i];
    if (c.ch === "\n") {
      const last = out[out.length - 1];
      if (last && last.t === "text") last.s += "\n";
      else out.push({ t: "text", s: "\n" });
      i++;
      continue;
    }
    // 同じ装飾の範囲(同じ行き先・改行まで)
    let j = i;
    while (j < chars.length && chars[j].ch !== "\n" && chars[j].href === c.href) j++;
    const run = chars.slice(i, j);
    if (c.href) {
      const s = safeHref(c.href);
      if (s) out.push({ t: "link", href: s.href, external: s.external, c: inlines(run) });
      else for (const n of inlines(run)) appendInline(out, n);
    } else for (const n of inlines(run)) appendInline(out, n);
    i = j;
  }
  return out;
}

function appendInline(out: RichNode[], n: RichText | RichBold) {
  const last = out[out.length - 1];
  if (n.t === "text" && last && last.t === "text") last.s += n.s;
  else out.push(n);
}

/** 保存値を、描くためのノードにする(失敗しない)。記号が無い文章は、文字 1 つだけ(値そのまま) */
export function parseRich(value: string): RichNode[] {
  const { chars, markup } = richChars(value);
  if (!markup) return value ? [{ t: "text", s: value }] : [];
  return groupChars(chars);
}

/** ノードに太字かリンクがあるか */
export const hasMarkup = (nodes: readonly RichNode[]) => nodes.some((n) => n.t !== "text");

const esc = (s: string) => s.replace(/[\\*[\]]/g, "\\$&");

/**
 * ノードを保存値に書き戻す。parseRich(serializeRich(nodes)) が nodes と同じになる(文字・装飾・行き先が、意図したとおりに読み直される)。
 *  - 太字かリンクがあるとき: すべての文字の \ * [ ] の前に「\」を足す。
 *  - 太字もリンクも無く、文字をそのまま書いても記号として読まれないとき: 文字をそのまま(「\」を足さない。記号の無い文章は読み替えをしないため、保存済みの文章は 1 バイトも変わらない)。
 *  - 太字もリンクも無いのに、文字が太字・リンクの形をしているとき(「**B**」「[B](/menu)」を文字として書いた・装飾を外した結果): 「\」を足しても、記号が 1 つも無い文章は読み替えをしないので、
 *    「\」がそのまま見えてしまう。そこで、最初の 1 文字(改行を除く)を、使えない行き先のリンク「[字](#)」で包んで「記号のある文章」にする(「[字](#)」は、リンクにならず、字だけが出る)。
 *    見える文字・装飾・行き先は意図したとおりで、文字として書いた記号は、装飾にならない
 */
export function serializeRich(nodes: readonly RichNode[]): string {
  if (!hasMarkup(nodes)) {
    const raw = nodes.map((n) => (n.t === "text" ? n.s : "")).join("");
    if (!richChars(raw).markup) return raw;
    const at = raw.search(/[^\n]/);
    if (at < 0) return raw;
    const head = String.fromCodePoint(raw.codePointAt(at)!); // サロゲートペアを割らない
    return `${raw.slice(0, at)}[${esc(head)}](#)${esc(raw.slice(at + head.length))}`;
  }
  const inline = (n: RichText | RichBold) => (n.t === "bold" ? `**${esc(n.s)}**` : esc(n.s));
  return nodes.map((n) => (n.t === "link" ? `[${n.c.map(inline).join("")}](${n.href})` : inline(n))).join("");
}

/**
 * 保存するときに、壊れた記号をそろえる(使えない行き先のリンクを外す・同じ行き先の連なりを 1 つにする)。
 * 「**太字」のような閉じ忘れは、文字として残る。記号が無い文章は、そのまま。書き戻すと長くなるとき(「\」が増えるとき)は、元のまま(上限を超えないように)
 */
export function normalizeRich(value: string): string {
  const out = serializeRich(parseRich(value));
  return out.length <= value.length ? out : value;
}

/** 見える文字だけ(記号を外した文字。検索結果の説明文・読み上げ用) */
export function richPlain(value: string): string {
  const { chars, markup } = richChars(value);
  return markup ? chars.map((c) => c.ch).join("") : value;
}

/**
 * 表示のために、ページへのリンク(page:<ID>)を URL に直す。links = ページの ID → 行き先の URL(公開ページは公開中のページだけ・プレビューと編集画面は下書きも)。
 * 行き先が無い(消えた・未公開のページ)リンクは、リンクを外して文字だけにする。page: を使っていない文章は、そのまま(同じ文字列を返す)。
 * 保存値は変えない(表示する側だけが使う)
 */
export function resolvePageLinks(value: string, links: Readonly<Record<number, string>> = {}): string {
  if (!value.includes("page:")) return value;
  const { chars, markup } = richChars(value);
  if (!markup || !chars.some((c) => c.href !== null && pageHrefId(c.href) !== null)) return value;
  return serializeRich(
    groupChars(
      chars.map((c) => {
        const id = c.href === null ? null : pageHrefId(c.href);
        return id === null ? c : { ...c, href: Object.hasOwn(links, id) ? links[id] : null };
      }),
    ),
  );
}

// ---------------------------------------------------------------- 文字の選択範囲への装飾(画面上の道具)

/** 保存値の範囲 [start, end) に掛かる、見える文字の範囲 [vs, ve)。記号だけを選んでいて見える文字が無いときは null */
function visibleRange(chars: readonly RChar[], start: number, end: number): [number, number] | null {
  let vs = 0;
  while (vs < chars.length && chars[vs].b <= start) vs++;
  let ve = vs;
  while (ve < chars.length && chars[ve].a < end) ve++;
  return ve > vs ? [vs, ve] : null;
}

export type RichFormat = { bold: boolean; link: string | null };

/** 範囲の装飾の状態: bold = 空白でない文字がすべて太字 / link = 範囲がすべて 1 つのリンクの中ならその行き先 */
export function formatOf(value: string, start: number, end: number): RichFormat {
  const { chars } = richChars(value);
  const r = visibleRange(chars, start, end);
  if (!r) return { bold: false, link: null };
  const body = chars.slice(r[0], r[1]);
  const solid = body.filter((c) => !isSpace(c.ch));
  const href = body[0].href;
  return { bold: solid.length > 0 && solid.every((c) => c.bold), link: href && body.every((c) => c.href === href) ? href : null };
}

/** 装飾を変えたあとの保存値と、元の範囲に当たる新しい範囲 */
export type RichEdit = { value: string; start: number; end: number };

function rebuild(chars: RChar[], vs: number, ve: number): RichEdit {
  const nodes = groupChars(chars);
  const value = serializeRich(nodes);
  // 新しい保存値で、見える文字 vs〜ve がどこに当たるか(装飾を変えても、見える文字の数・順番は変わらない)
  const after = richChars(value).chars;
  const start = vs < after.length ? after[vs].a : value.length;
  const end = ve - 1 < after.length && ve > vs ? after[ve - 1].b : start;
  return { value, start, end };
}

/** 範囲を太字にする(範囲の文字がすべて太字なら、太字を外す)。範囲が空(記号だけ・0 文字)のときは null */
export function toggleBold(value: string, start: number, end: number): RichEdit | null {
  const { chars } = richChars(value);
  const r = visibleRange(chars, start, end);
  if (!r) return null;
  const solid = chars.slice(r[0], r[1]).filter((c) => !isSpace(c.ch) && c.ch !== "\n");
  if (!solid.length) return null;
  const on = !solid.every((c) => c.bold);
  const next = chars.map((c, i) => (i >= r[0] && i < r[1] && c.ch !== "\n" ? { ...c, bold: on } : c));
  return rebuild(next, r[0], r[1]);
}

/** 範囲をリンクにする。行き先が使えない形のとき・範囲が空のときは null */
export function setLink(value: string, start: number, end: number, href: string): RichEdit | null {
  const s = safeHref(href);
  if (!s) return null;
  const { chars } = richChars(value);
  const r = visibleRange(chars, start, end);
  if (!r) return null;
  const next = chars.map((c, i) => (i >= r[0] && i < r[1] && c.ch !== "\n" ? { ...c, href: s.href } : c));
  return rebuild(next, r[0], r[1]);
}

/** リンクを外す。範囲(またはカーソル)が掛かっているリンクを、まるごと外す。リンクが無ければ null */
export function removeLink(value: string, start: number, end: number): RichEdit | null {
  const { chars } = richChars(value);
  const r = visibleRange(chars, start, Math.max(end, start + 1)) ?? visibleRange(chars, start - 1, start);
  if (!r) return null;
  const hit = new Set(chars.slice(r[0], r[1]).map((c) => c.href).filter((h): h is string => h !== null));
  if (!hit.size) return null;
  // 範囲に触れているリンクを、前後に続く分までまるごと外す
  let a = r[0];
  let b = r[1];
  while (a > 0 && chars[a - 1].href !== null && hit.has(chars[a - 1].href as string)) a--;
  while (b < chars.length && chars[b].href !== null && hit.has(chars[b].href as string)) b++;
  const next = chars.map((c, i) => (i >= a && i < b && c.href !== null && hit.has(c.href) ? { ...c, href: null } : c));
  const first = a;
  const last = b;
  return rebuild(next, first, last);
}

/** カーソル(または範囲)の位置にあるリンク。見える文字の範囲を保存値の位置で返す。無ければ null */
export function linkAt(value: string, start: number, end: number): { href: string; start: number; end: number; text: string } | null {
  const { chars, markup } = richChars(value);
  if (!markup) return null;
  const r = visibleRange(chars, start, Math.max(end, start + 1)) ?? visibleRange(chars, start - 1, start);
  if (!r) return null;
  const href = chars[r[0]].href;
  if (!href) return null;
  let a = r[0];
  let b = r[1];
  while (a > 0 && chars[a - 1].href === href) a--;
  while (b < chars.length && chars[b].href === href) b++;
  return { href, start: chars[a].a, end: chars[b - 1].b, text: chars.slice(a, b).map((c) => c.ch).join("") };
}

// ---------------------------------------------------------------- 太字・リンクを許す欄(def.ts の rich)

/** 場所(items.2.body)が、定義の書き方(items.*.body。番号は *)に当たるか */
export function isRichPath(patterns: readonly string[] | undefined, path: string): boolean {
  if (!patterns?.length) return false;
  const p = path.split(".");
  return patterns.some((pat) => {
    const q = pat.split(".");
    return q.length === p.length && q.every((seg, i) => (seg === "*" ? /^\d+$/.test(p[i]) : seg === p[i]));
  });
}

/** 内容(props)の中で、太字・リンクを許す欄の文字を、fn で置き換える(書き換えた分だけ新しいオブジェクトにする) */
export function mapRichStrings<P>(props: P, patterns: readonly string[] | undefined, fn: (value: string, path: string) => string): P {
  if (!patterns?.length) return props;
  const walk = (node: unknown, path: string): unknown => {
    if (typeof node === "string") return path && isRichPath(patterns, path) ? fn(node, path) : node;
    if (Array.isArray(node)) {
      let changed = false;
      const next = node.map((x, i) => {
        const y = walk(x, path ? `${path}.${i}` : String(i));
        if (y !== x) changed = true;
        return y;
      });
      return changed ? next : node;
    }
    if (node && typeof node === "object") {
      let changed = false;
      const next: Record<string, unknown> = {};
      for (const [k, x] of Object.entries(node)) {
        const y = walk(x, path ? `${path}.${k}` : k);
        if (y !== x) changed = true;
        next[k] = y;
      }
      return changed ? next : node;
    }
    return node;
  };
  return walk(props, "") as P;
}

/** AI が返した文章に、元の文章に無い行き先のリンクがあれば、リンクを外す(AI に行き先を作らせない)。太字はそのまま */
export function keepKnownLinks(original: string, proposed: string): string {
  const known = new Set(richChars(original).chars.map((c) => c.href).filter((h): h is string => h !== null));
  const { chars, markup } = richChars(proposed);
  if (!markup || !chars.some((c) => c.href && !known.has(c.href))) return proposed;
  return serializeRich(groupChars(chars.map((c) => (c.href && !known.has(c.href) ? { ...c, href: null } : c))));
}

/** 見える文字の n 文字目の前(カーソルの位置)が、保存値のどこに当たるか(画面に描いた文章を押したとき、記号を見せる欄のどこにカーソルを置くか) */
export function rawIndexOfVisible(value: string, visible: number): number {
  const { chars } = richChars(value);
  if (visible <= 0) return chars.length ? chars[0].a : 0;
  if (visible >= chars.length) return value.length;
  return chars[visible].a;
}
