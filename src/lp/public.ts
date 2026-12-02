import "server-only";
import type { LpSectionType } from "./core/doc";
import { lpHost } from "./host/server";
import { listLpPages } from "./server/store";

// LP(将来の CMS)の外から使う入口(サーバー用)。
// サロンのアプリ側(ナビ・設定・Instagram / Google 連携など)は、LP の機能をここからだけ使う。
// LP の中のファイルを直接読まないことで、LP を別のアプリへ切り出すときに、直す場所がここだけになる(ESLint で確かめる)
export * from "./public-edge";
export { lpAccess, type LpAccess } from "./server/guards";
export { getLpSettings, lpHosts, saveLpSettings } from "./server/settings";
export { currentAdminOrigin } from "./server/origin";
export { invalidateLpInAction, invalidateLpInRoute } from "./server/cache";
// LP 全体の設定(業種・予約ボタンの行き先)のフォーム。CMS モードでは「店舗情報」の画面に出す
export { LpSiteSettingsForm } from "./editor/site-settings-form";

/** AI への前提「日本の◯◯」(サイトの設定の業種から。口コミの返信の下書きなど、LP の外の AI でも同じ前提を使う) */
export const lpAiPersona = (): Promise<string> => lpHost.ai.persona();

/**
 * その種類のセクションを置いている LP(非表示のセクションは数えない)。
 * state: published = 公開中のページに出ている / draft = 下書きにだけある(公開すると出る)
 */
export type LpPageUse = { id: number; title: string; state: "published" | "draft" };
export async function lpPagesUsingSection(type: LpSectionType): Promise<LpPageUse[]> {
  const has = (doc: { sections: { type: string; hidden: boolean }[] } | null) => Boolean(doc?.sections.some((s) => s.type === type && !s.hidden));
  const out: LpPageUse[] = [];
  for (const p of await listLpPages()) {
    if (has(p.published)) out.push({ id: p.id, title: p.title, state: "published" });
    else if (has(p.draft)) out.push({ id: p.id, title: p.title, state: "draft" });
  }
  return out;
}
