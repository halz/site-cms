// 「検索での見つかりやすさ」の「直す」の行き先(設定の画面・編集画面)。詳細のカードと編集画面のパネルが同じものを使う
import type { SeoFix } from "@/lp/core/seo-check";
import { editorFixParam, seoAnchorId, type SeoFrom, seoFromParam } from "@/lp/core/seo-from";
import { lpSettingsPath } from "@/lp/host/site";

type SettingsTo = keyof typeof lpSettingsPath;

/** 設定の画面へ(戻る札のための ?from= と、直す欄の目印を付ける) */
export function seoSettingsHref(to: SettingsTo, anchor: string | null, from: SeoFrom): string {
  const id = seoAnchorId(anchor);
  return `${lpSettingsPath[to]}?from=${seoFromParam(from)}${id ? `#${id}` : ""}`;
}

/** 詳細の画面から、編集画面を開いて直す行き先 */
export const seoEditorHref = (pageId: number, fix: SeoFix): string | null => {
  const p = editorFixParam(fix);
  return p ? `/admin/lp-editor/${pageId}?fix=${encodeURIComponent(p)}` : null;
};

/** リンクで行ける「直す」の行き先(押して動くもの = input・gbp は null) */
export function seoFixHref(fix: SeoFix, pageId: number, from: SeoFrom): string | null {
  if (fix.kind === "settings") return seoSettingsHref(fix.to, fix.anchor, from);
  if (fix.kind === "section" || fix.kind === "add") return seoEditorHref(pageId, fix);
  return null;
}
