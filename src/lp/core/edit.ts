// LP 編集画面の操作(セクションの追加・移動・複製・削除、文章の書き換え、元に戻す)。DB には触らない純関数。
// どれも元の doc を変えずに新しい doc を返す(React の state にそのまま入れられる)。
import type { LpFixedCta } from "./contacts";
import { LP_HEADER_LINK_MAX, LP_MAX_SECTIONS, LP_SECTIONS, type LpDoc, type LpHeader, type LpParallax, type LpSection, type LpSectionType, type LpTheme, newSection, normalizeProps } from "./doc";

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
