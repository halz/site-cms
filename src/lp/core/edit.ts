// LP 編集画面の操作(セクションの追加・移動・複製・削除、文章の書き換え、元に戻す)。DB には触らない純関数。
// どれも元の doc を変えずに新しい doc を返す(React の state にそのまま入れられる)。
import type { LpFixedCta } from "./contacts";
import { LP_HEADER_LINK_MAX, LP_MAX_SECTIONS, LP_SECTIONS, type LpDoc, type LpHeader, type LpParallax, type LpSection, type LpSectionType, type LpTheme, newSection, normalizeProps, sectionDef, sectionListDef } from "./doc";
import { image } from "./kit";
import type { ListDef } from "./section-def";

const mapSection = (doc: LpDoc, id: string, fn: (s: LpSection) => LpSection): LpDoc => ({ ...doc, sections: doc.sections.map((s) => (s.id === id ? fn(s) : s)) });

/**
 * セクションの内容の 1 か所を書き換える。path は "title" や "button.label" のように「.」でたどる。
 * 途中が無い・型が違うときは何もしない(壊れた値を作らない)
 */
export function setSectionProp(doc: LpDoc, id: string, path: string, value: unknown): LpDoc {
  const keys = path.split(".");
  const set = (o: unknown, i: number): unknown => {
    if (!o || typeof o !== "object") return o;
    const k = keys[i];
    // 一覧の項目は番号でたどる(例: "items.1.title")
    const isArr = Array.isArray(o);
    if (isArr && !/^\d+$/.test(k)) return o;
    const cur = o as Record<string, unknown>;
    if (!(k in cur)) return o;
    const replace = (v: unknown) => {
      if (isArr) {
        const copy = [...(o as unknown[])];
        copy[Number(k)] = v;
        return copy;
      }
      return { ...cur, [k]: v };
    };
    if (i === keys.length - 1) {
      const before = cur[k];
      // 文字は文字、真偽は真偽、配列は配列、写真(null か文字)だけ置き換えられる
      const ok =
        (typeof before === typeof value && Array.isArray(before) === Array.isArray(value) && (before === null) === (value === null)) ||
        (before === null && typeof value === "string") ||
        (typeof before === "string" && value === null);
      return ok ? replace(value) : o;
    }
    return replace(set(cur[k], i + 1));
  };
  return mapSection(doc, id, (s) => ({ ...s, props: set(s.props, 0) }) as LpSection);
}

const PROBE = "あ".repeat(20000);
const limitCache = new Map<string, number | null>();

/**
 * 文字の 1 か所に入れられる最大の文字数。保存するときの正規化(def.ts の normalize)が実際に切る長さを、
 * 長い文字を入れて試して調べる(定義の上限と画面の上限が食い違わないように、数字を二重に持たない)。
 * 上限が無い・自由な文字の場所でない(種類の選択・URL など)ときは null。番号(items.0.title など)は * にしてまとめて覚える
 */
export function textLimit(section: LpSection, path: string): number | null {
  const key = `${section.type}:${path.replace(/\.\d+(?=\.|$)/g, ".*")}`;
  const hit = limitCache.get(key);
  if (hit !== undefined) return hit;
  let limit: number | null = null;
  if (typeof getSectionProp(section, path) === "string") {
    const probed = setSectionProp({ sections: [section] } as LpDoc, section.id, path, PROBE).sections[0];
    const after = getSectionProp({ ...probed, props: normalizeProps(probed.type, probed.props) } as LpSection, path);
    // 入れた文字がそのまま(先頭から)残る場所だけが、文字数で切る場所。種類・URL など、別の値に直される場所は対象外
    if (typeof after === "string" && after.length > 0 && after.length < PROBE.length && PROBE.startsWith(after)) limit = after.length;
  }
  limitCache.set(key, limit);
  return limit;
}

/** 上限を超えた分を切る(サロゲートペアの途中では切らない) */
export function clampText(v: string, max: number | null): string {
  if (max === null || v.length <= max) return v;
  const cut = v.slice(0, max);
  const last = cut.charCodeAt(cut.length - 1);
  return last >= 0xd800 && last <= 0xdbff ? cut.slice(0, -1) : cut;
}

/** セクションの内容の 1 か所を読む(サイドバーの入力欄用) */
export function getSectionProp(section: LpSection, path: string): unknown {
  return path.split(".").reduce<unknown>((o, k) => (o && typeof o === "object" ? (o as Record<string, unknown>)[k] : undefined), section.props);
}

export function setVariant(doc: LpDoc, id: string, variant: string): LpDoc {
  return mapSection(doc, id, (s) => (LP_SECTIONS[s.type].variants.some((v) => v.id === variant) ? { ...s, variant } : s));
}

export function setHidden(doc: LpDoc, id: string, hidden: boolean): LpDoc {
  return mapSection(doc, id, (s) => ({ ...s, hidden }));
}

export function setTheme(doc: LpDoc, theme: Partial<LpTheme>): LpDoc {
  return { ...doc, theme: { ...doc.theme, ...theme } };
}

/** ヘッダーの設定の一部を変える */
export function setHeader(doc: LpDoc, patch: Partial<LpHeader>): LpDoc {
  return { ...doc, header: { ...doc.header, ...patch } };
}

/** 画面に固定する予約・連絡ボタンの設定の一部を変える */
export function setFixedCta(doc: LpDoc, patch: Partial<LpFixedCta>): LpDoc {
  return { ...doc, fixedCta: { ...doc.fixedCta, ...patch } };
}

/** ヘッダーのページ内のリンクを足す・外す(上限を超えては足さない) */
export function toggleHeaderLink(doc: LpDoc, sectionId: string, on: boolean): LpDoc {
  const has = doc.header.links.some((l) => l.sectionId === sectionId);
  if (on === has) return doc;
  if (on) {
    if (doc.header.links.length >= LP_HEADER_LINK_MAX || !doc.sections.some((s) => s.id === sectionId)) return doc;
    return setHeader(doc, { links: [...doc.header.links, { sectionId, label: "" }] });
  }
  return setHeader(doc, { links: doc.header.links.filter((l) => l.sectionId !== sectionId) });
}

/** ヘッダーのページ内のリンクの名前(空なら既定の名前) */
export function setHeaderLinkLabel(doc: LpDoc, sectionId: string, label: string): LpDoc {
  return setHeader(doc, { links: doc.header.links.map((l) => (l.sectionId === sectionId ? { ...l, label: label.slice(0, 16) } : l)) });
}

/** パララックスの調整(背景の写真の位置・大きさ、カードの透過度)の一部を変える */
export function setParallax(doc: LpDoc, patch: Partial<LpParallax>): LpDoc {
  return setTheme(doc, { parallax: { ...doc.theme.parallax, ...patch } });
}

/** 上(delta = -1)・下(+1)へ動かす。端なら何もしない */
export function moveSection(doc: LpDoc, id: string, delta: number): LpDoc {
  const i = doc.sections.findIndex((s) => s.id === id);
  const j = i + delta;
  if (i < 0 || j < 0 || j >= doc.sections.length) return doc;
  const sections = [...doc.sections];
  [sections[i], sections[j]] = [sections[j], sections[i]];
  return { ...doc, sections };
}

/** index の位置(移動したあとの並び順での位置。0 = 先頭)へ動かす。範囲の外・今と同じ位置なら何もしない(画面の上でドラッグして並べ替えるときに使う) */
export function moveSectionTo(doc: LpDoc, id: string, index: number): LpDoc {
  const i = doc.sections.findIndex((s) => s.id === id);
  if (i < 0 || !Number.isInteger(index) || index < 0 || index >= doc.sections.length || index === i) return doc;
  const sections = [...doc.sections];
  const [s] = sections.splice(i, 1);
  sections.splice(index, 0, s);
  return { ...doc, sections };
}

/** すぐ下に複製する。上限に達していれば何もしない */
export function duplicateSection(doc: LpDoc, id: string, newId: string): LpDoc {
  const i = doc.sections.findIndex((s) => s.id === id);
  if (i < 0 || doc.sections.length >= LP_MAX_SECTIONS) return doc;
  const copy = { ...structuredClone(doc.sections[i]), id: newId };
  return { ...doc, sections: [...doc.sections.slice(0, i + 1), copy, ...doc.sections.slice(i + 1)] };
}

export function removeSection(doc: LpDoc, id: string): LpDoc {
  // ヘッダーのページ内のリンクも外す(元に戻すと一緒に戻る)
  return { ...doc, sections: doc.sections.filter((s) => s.id !== id), header: { ...doc.header, links: doc.header.links.filter((l) => l.sectionId !== id) } };
}

/** index の位置(0 = 先頭、sections.length = 最後)に新しいセクションを入れる。上限に達していれば何もしない */
export function insertSection(doc: LpDoc, index: number, type: LpSectionType, newId: string): LpDoc {
  if (doc.sections.length >= LP_MAX_SECTIONS) return doc;
  const at = Math.max(0, Math.min(doc.sections.length, index));
  return { ...doc, sections: [...doc.sections.slice(0, at), newSection(type, newId) as LpSection, ...doc.sections.slice(at)] };
}

// ---- 一覧の項目・写真(画面の上での直接編集。デザイン仕様 3.4・3.3) ----
// 一覧の場所(listPath)は、"items" や "categories.1.rows" のように、入れ子の項目は番号でたどる。
// 定義(def.ts の lists)に無い場所・範囲の外・上限を超える操作は、何もしない(同じ doc を返す)。結果は、保存するときと同じ正規化を通す

/** "categories.1.rows" → "categories.*.rows"(定義の lists の path の形) */
const genericListPath = (path: string) => path.split(".").map((k) => (/^\d+$/.test(k) ? "*" : k)).join(".");

/**
 * そのセクションにある、画面の上で触れる一覧の実物(定義の lists の入れ子を、番号つきの場所にほどく。例: "categories.*.rows" → "categories.0.rows"・"categories.1.rows")。
 * 外側の一覧が先。写真(photo)だけで項目を作れない一覧(ギャラリー)も含む
 */
export function listInstances(section: LpSection): { path: string; def: ListDef; count: number }[] {
  const out: { path: string; def: ListDef; count: number }[] = [];
  for (const def of sectionDef(section.type).lists ?? []) {
    const expand = (segs: string[], at: number, prefix: string[]): string[][] => {
      if (at === segs.length) return [prefix];
      if (segs[at] !== "*") return expand(segs, at + 1, [...prefix, segs[at]]);
      const arr = getSectionProp(section, prefix.join("."));
      return Array.isArray(arr) ? arr.flatMap((_, i) => expand(segs, at + 1, [...prefix, String(i)])) : [];
    };
    for (const segs of expand(def.path.split("."), 0, [])) {
      const path = segs.join(".");
      const v = getSectionProp(section, path);
      if (Array.isArray(v)) out.push({ path, def, count: v.length });
    }
  }
  return out;
}

/** 一覧を書き換える。fn が null を返す(= 何もしない)ときは、同じ doc を返す */
function editList(doc: LpDoc, id: string, listPath: string, fn: (items: unknown[], def: ListDef) => unknown[] | null): LpDoc {
  const sec = doc.sections.find((s) => s.id === id);
  if (!sec) return doc;
  const def = sectionListDef(sec.type, genericListPath(listPath));
  const cur = getSectionProp(sec, listPath);
  if (!def || !Array.isArray(cur)) return doc;
  const next = fn(cur, def);
  if (!next) return doc;
  const written = setSectionProp(doc, id, listPath, next);
  if (written === doc) return doc;
  return mapSection(written, id, (s) => ({ ...s, props: normalizeProps(s.type, s.props) }) as LpSection);
}

const listLength = (doc: LpDoc, id: string, listPath: string): number => {
  const sec = doc.sections.find((s) => s.id === id);
  const v = sec ? getSectionProp(sec, listPath) : undefined;
  return Array.isArray(v) ? v.length : -1;
};

/**
 * index の位置(0 = 先頭、長さ = 最後)に項目を入れる。item を渡さなければ、定義の新しい項目(空)。
 * 上限に達している・範囲の外・項目を作れない一覧(ギャラリーは item に写真を渡す)・正規化で消える項目は、何もしない
 */
export function addListItems(doc: LpDoc, id: string, listPath: string, index: number, items?: unknown[]): LpDoc {
  const out = editList(doc, id, listPath, (cur, def) => {
    if (!Number.isInteger(index) || index < 0 || index > cur.length) return null;
    const add = items ?? (def.create ? [def.create()] : []);
    const room = def.max - cur.length;
    if (add.length === 0 || room <= 0) return null;
    return [...cur.slice(0, index), ...add.slice(0, room), ...cur.slice(index)];
  });
  // 正規化で項目が消えた(写真が空のギャラリーなど)ときは、足さなかったことにする
  return listLength(out, id, listPath) > listLength(doc, id, listPath) ? out : doc;
}

export const addListItem = (doc: LpDoc, id: string, listPath: string, index: number, item?: unknown): LpDoc => addListItems(doc, id, listPath, index, item === undefined ? undefined : [item]);

/** index の項目を外す。範囲の外なら何もしない */
export function removeListItem(doc: LpDoc, id: string, listPath: string, index: number): LpDoc {
  return editList(doc, id, listPath, (cur) => (Number.isInteger(index) && index >= 0 && index < cur.length ? cur.filter((_, i) => i !== index) : null));
}

/** from の項目を、動かしたあとの並びで to の位置へ動かす。範囲の外・同じ位置なら何もしない(項目は増えも減りもしない) */
export function moveListItem(doc: LpDoc, id: string, listPath: string, from: number, to: number): LpDoc {
  return editList(doc, id, listPath, (cur) => {
    if (![from, to].every((n) => Number.isInteger(n) && n >= 0 && n < cur.length) || from === to) return null;
    const next = [...cur];
    const [it] = next.splice(from, 1);
    next.splice(to, 0, it);
    return next;
  });
}

/**
 * 写真 1 枚を差し替える(path = "image"・"steps.1.image"・"images.0.src" など)。url = null で外す(外せない写真・写真でない場所は何もしない)。
 * 写真の場所は、いまの値が null か写真の URL のもの。保存するときの正規化を通って、url がそのまま残らなければ何もしない
 */
export function setSectionPhoto(doc: LpDoc, id: string, path: string, url: string | null): LpDoc {
  const sec = doc.sections.find((s) => s.id === id);
  if (!sec) return doc;
  const before = getSectionProp(sec, path);
  if (before !== null && (typeof before !== "string" || image(before) === null)) return doc;
  if (url !== null && image(url) === null) return doc;
  const written = setSectionProp(doc, id, path, url);
  if (written === doc) return doc;
  const out = mapSection(written, id, (s) => ({ ...s, props: normalizeProps(s.type, s.props) }) as LpSection);
  const after = out.sections.find((s) => s.id === id);
  return after && getSectionProp(after, path) === url ? out : doc;
}

// ---- 写真の保存待ちのあいだの追いかけ(画面の上での直接編集) ----
// 写真を選んでから保存が終わるまでのあいだに、項目の並べ替え・削除・セクションの移動や削除・元に戻すが入ることがある。
// 番号つきの場所("items.0.photo")をそのまま使うと、別の項目へ入ってしまう。選んだ時点で「その項目の中身(と、同じ一覧の項目の中身・写真の並び)」を控え、
// 終わったときに、いまの内容の中から同じ項目を探す。見分けられなければ null(入れない)。

/** 一覧の項目の中の写真の場所("steps.1.image" → 一覧 "steps"・番号 1・"image") */
const PHOTO_IN_LIST = /^(.*)\.(\d+)\.([^.]+)$/;
const asUrl = (v: unknown): string | null => (typeof v === "string" ? v : null);

/**
 * 保存待ちの写真の場所の控え。was = 選んだときの写真(無ければ null)/
 * list = 同じ一覧の、項目の中身(JSON)と写真の並び(一覧の中の写真でなければ null)
 */
export type PhotoSlot = { sectionId: string; path: string; was: string | null; list: { items: string[]; photos: (string | null)[] } | null };

/** 一覧の項目の中身と写真の並びを読む */
function readPhotoList(sec: LpSection, list: string, leaf: string): { items: string[]; photos: (string | null)[] } | null {
  const arr = getSectionProp(sec, list);
  if (!Array.isArray(arr)) return null;
  return { items: arr.map((x) => JSON.stringify(x) ?? ""), photos: arr.map((_, i) => asUrl(getSectionProp(sec, `${list}.${i}.${leaf}`))) };
}

/** 写真の場所の控えを作る。セクションが無い・一覧が無いときは null */
export function photoSlot(doc: LpDoc, sectionId: string, path: string): PhotoSlot | null {
  const sec = doc.sections.find((s) => s.id === sectionId);
  if (!sec) return null;
  const was = asUrl(getSectionProp(sec, path));
  const m = PHOTO_IN_LIST.exec(path);
  if (!m) return { sectionId, path, was, list: null };
  const list = readPhotoList(sec, m[1], m[3]);
  return list ? { sectionId, path, was, list } : null;
}

/**
 * 控えの写真が、いまの内容のどこにあるか(番号つきの場所)。見分けられなければ null。順に確かめる:
 *  1. 選んだ項目と中身がまったく同じ項目(同じ中身が複数あれば、同じ順番のもの)
 *  2. 中身を書き換えていたとき(写真の説明を打った など): 選んだ写真がちょうど 1 つなら、それ
 *  3. 選んだ項目の中身だけが変わって、ほかの項目と並びが同じなら、同じ番号
 * セクションが無い・一覧が無い・どれにも当てはまらない(項目を消した・並べ替えと書き換えが重なった)ときは null
 */
export function locatePhoto(doc: LpDoc, slot: PhotoSlot): string | null {
  const sec = doc.sections.find((s) => s.id === slot.sectionId);
  if (!sec) return null;
  const m = PHOTO_IN_LIST.exec(slot.path);
  if (!m || slot.list === null) return slot.path;
  const idx = Number(m[2]);
  const now = readPhotoList(sec, m[1], m[3]);
  if (!now) return null;
  const at = (i: number) => `${m[1]}.${i}.${m[3]}`;
  const own = slot.list.items[idx];
  const before = slot.list.items.flatMap((x, i) => (x === own ? [i] : []));
  const same = now.items.flatMap((x, i) => (x === own ? [i] : []));
  if (same.length > 0 && same.length === before.length) return at(same[before.indexOf(idx)]);
  if (slot.was !== null) {
    const was = slot.was;
    const found = now.photos.flatMap((v, i) => (v === was ? [i] : []));
    if (slot.list.photos.filter((v) => v === was).length === 1 && found.length === 1) return at(found[0]);
  }
  if (now.items.length === slot.list.items.length && now.items.every((x, i) => i === idx || x === slot.list!.items[i])) return slot.path;
  return null;
}

/** 写真が一覧の 1 項目そのもの(ギャラリー)なら、その一覧と番号 */
export function galleryItemOf(section: LpSection, path: string): { list: string; index: number } | null {
  const m = PHOTO_IN_LIST.exec(path);
  return m && sectionListDef(section.type, genericListPath(m[1]))?.photo === m[3] ? { list: m[1], index: Number(m[2]) } : null;
}

/**
 * 保存できた写真を、控えの場所へ入れる(1 回の差し替え = 1 つの doc。ギャラリーの項目なら、2 枚目以降はその後ろへ足す。まとめて 1 手)。
 * 場所が見分けられない・差し替えが通らないときは null(何も入れない)。added = 足した枚数 / skipped = 上限で足せなかった枚数
 */
export function placePhotos(doc: LpDoc, slot: PhotoSlot, urls: string[]): { doc: LpDoc; path: string; added: number; skipped: number } | null {
  const path = locatePhoto(doc, slot);
  if (!path || urls.length === 0) return null;
  const first = setSectionPhoto(doc, slot.sectionId, path, urls[0]);
  if (first === doc) return null;
  const rest = urls.slice(1);
  const sec = first.sections.find((s) => s.id === slot.sectionId);
  const at = sec ? galleryItemOf(sec, path) : null;
  if (!rest.length || !at) return { doc: first, path, added: 0, skipped: at ? 0 : rest.length };
  const out = addListItems(first, slot.sectionId, at.list, at.index + 1, rest.map((src) => ({ src, caption: "" })));
  const added = listLength(out, slot.sectionId, at.list) - listLength(first, slot.sectionId, at.list);
  return { doc: out, path, added, skipped: rest.length - added };
}

// ---- 元に戻す・やり直す ----

export type History = { past: LpDoc[]; present: LpDoc; future: LpDoc[]; lastKey: string | null; lastAt: number };

export const HISTORY_LIMIT = 100;
/** 同じ場所への入力が続く間(この時間内)は、元に戻す 1 回分にまとめる */
export const COALESCE_MS = 1200;

export const initHistory = (doc: LpDoc): History => ({ past: [], present: doc, future: [], lastKey: null, lastAt: 0 });

/**
 * 変更を記録する。key が前回と同じで COALESCE_MS 以内なら、前回の記録にまとめる(1 文字ずつ戻らないように)。
 * key = null の操作(デザイン案の切り替え・移動など)は、毎回 1 回分にする
 */
export function commit(h: History, next: LpDoc, key: string | null, now: number): History {
  if (next === h.present) return h;
  const merge = key !== null && key === h.lastKey && now - h.lastAt < COALESCE_MS;
  return {
    past: merge ? h.past : [...h.past, h.present].slice(-HISTORY_LIMIT),
    present: next,
    future: [],
    lastKey: key,
    lastAt: now,
  };
}

export function undo(h: History): History {
  if (!h.past.length) return h;
  return { past: h.past.slice(0, -1), present: h.past[h.past.length - 1], future: [h.present, ...h.future], lastKey: null, lastAt: 0 };
}

export function redo(h: History): History {
  if (!h.future.length) return h;
  return { past: [...h.past, h.present], present: h.future[0], future: h.future.slice(1), lastKey: null, lastAt: 0 };
}
