// 「直す」で設定の画面へ行ったあと、元の場所へ戻る札(?from=)と、編集画面へ直接飛ぶ指定(?fix=)。純関数。
// どちらも URL から来る値なので、決まった形のものだけを受け取り、ほかは無視する
import type { SeoFix, SeoItem } from "./seo-check";

/** 戻り先: lp = 編集画面 / lpd = ページの詳細の「検索での見つかりやすさ」 */
export type SeoFrom = { kind: "lp" | "lpd"; id: number };

export function parseSeoFrom(raw: unknown): SeoFrom | null {
  if (typeof raw !== "string") return null;
  const m = /^(lp|lpd)-(\d{1,9})$/.exec(raw);
  if (!m) return null;
  const id = Number(m[2]);
  return Number.isSafeInteger(id) && id > 0 ? { kind: m[1] as "lp" | "lpd", id } : null;
}

export const seoFromParam = (f: SeoFrom): string => `${f.kind}-${f.id}`;

/** 戻るリンク(行き先と名前) */
export function seoFromBack(f: SeoFrom): { href: string; label: string } {
  return f.kind === "lp" ? { href: `/admin/lp-editor/${f.id}`, label: "← ページの編集に戻る" } : { href: `/admin/lp/${f.id}#seo`, label: "← 検索のチェックに戻る" };
}

/** 「直す」の欄の目印の名前 → 設定の画面の欄の id */
const ANCHOR_ID: Record<string, string> = {
  shopName: "shopName",
  shopAddress: "shopAddress",
  shopPhone: "shopPhone",
  indexable: "seo-indexable-switch",
  shareImage: "seo-shareImage",
  googleVerification: "seo-googleVerification",
  instagram: "instagramHandle",
  sns: "sns-x",
};
export const seoAnchorId = (anchor: string | null): string | null => (anchor && Object.hasOwn(ANCHOR_ID, anchor) ? ANCHOR_ID[anchor] : null);

/** 編集画面へ直接飛ぶ指定(?fix=)。詳細の画面の「直す」が作る */
export function editorFixParam(fix: SeoFix): string | null {
  if (fix.kind === "section") return `section:${fix.sectionId}:${fix.path ?? ""}`;
  if (fix.kind === "add") return `add:${fix.type}`;
  return null;
}

export type EditorFix = { kind: "section"; sectionId: string; path: string | null } | { kind: "add"; type: string };

/** ?fix= を読む。形が違うもの・いまの下書きに無いセクションは無視(null) */
export function parseEditorFix(raw: unknown, sectionIds: readonly string[], types: readonly string[]): EditorFix | null {
  if (typeof raw !== "string" || raw.length > 200) return null;
  const [kind, a, ...rest] = raw.split(":");
  if (kind === "add" && a && rest.length === 0 && types.includes(a)) return { kind: "add", type: a };
  if (kind === "section" && a && rest.length === 1 && sectionIds.includes(a)) {
    const path = rest[0];
    if (path === "") return { kind: "section", sectionId: a, path: null };
    if (/^[A-Za-z0-9_.]{1,80}$/.test(path)) return { kind: "section", sectionId: a, path };
  }
  return null;
}

/**
 * 詳細の画面の「直す」(?fix=)で開いたとき、その行き先を持つ「要改善」の項目(戻ったあと、フォーカスを返す先)。
 * ?fix= で検証を通った値(parseEditorFix の結果)だけを使い、受け付ける形は広げない。同じ行き先の項目が複数あれば、並びが先のもの。無ければ null
 */
export function seoItemForFix(items: readonly SeoItem[], fix: EditorFix): SeoItem["id"] | null {
  const hit = items.find((x) => {
    const f = x.fix;
    if (x.ok || !f) return false;
    if (fix.kind === "add") return f.kind === "add" && f.type === fix.type;
    return f.kind === "section" && f.sectionId === fix.sectionId && (f.path ?? null) === fix.path;
  });
  return hit ? hit.id : null;
}
