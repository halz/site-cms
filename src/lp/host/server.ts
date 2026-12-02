import "server-only";
import { and, eq, gte } from "drizzle-orm";
import { cookies } from "next/headers";
import { db } from "@/db/client";
import { auditLogs } from "@/db/schema";
import { generateJson } from "@/lib/ai/client";
import { getAiSettings, isAiFeatureReady } from "@/lib/ai/settings";
import { auditActor } from "@/lib/auth";
import { countLpAiThisMonth } from "@/lib/data/ai-usage";
import { audit } from "@/lib/data/audit";
import { AI_PROVIDER_LABELS, lpAiRemaining } from "@/lib/domain/ai";
import { mayEditLp, mayPublishLp } from "@/lib/domain/permissions";
import { getSessionRole, SESSION_COOKIE } from "@/lib/session";
import { getPermissionSettings } from "@/lib/settings";
import { lpPersona } from "@/lp/core/doc";
import type { LpHost } from "@/lp/core/ports";
import { getLpSettings } from "@/lp/server/settings";
import { data } from "./data";
import { lpFeatures } from "./features";
import { lpSite } from "./site";

// 差し込み口の実装(サロンの管理画面に組み込むときのもの)。
// LP のコードのうち、サロンの機能("@/lib/…" など)を読んでよいのは、この host フォルダだけ(ESLint で確かめる)。
// 形の決まりは src/lp/core/ports.ts

export const lpHost: LpHost = {
  auth: {
    /** Godmode は機能がオンなら全部。スタッフは「設定 → 権限」で許可されたものだけ */
    async access() {
      const store = await cookies();
      const [role, p, s] = await Promise.all([getSessionRole(store.get(SESSION_COOKIE)?.value), getPermissionSettings(), getLpSettings()]);
      const edit = mayEditLp(role, p, s.enabled);
      const publish = mayPublishLp(role, p, s.enabled);
      return { enabled: s.enabled, edit, publish, view: edit || publish };
    },
    actor: () => auditActor(),
  },

  audit: {
    async record(action, { pageId, details }) {
      await audit(action, { targetType: "lp", targetId: pageId, details });
    },
    async recent(action, pageId, actor, sinceIso) {
      const row = await db.query.auditLogs.findFirst({
        where: and(eq(auditLogs.action, action), eq(auditLogs.targetType, "lp"), eq(auditLogs.targetId, pageId), eq(auditLogs.actor, actor), gte(auditLogs.createdAt, sinceIso)),
        columns: { id: true },
      });
      return row != null;
    },
  },

  ai: {
    /** LP の AI 編集: 「設定 → AI 連携」でオンにしていて、接続先の設定が済んでいるときだけ使える */
    async status() {
      const [s, used] = await Promise.all([getAiSettings(), countLpAiThisMonth()]);
      const { provider, model } = s.features.lp;
      return { ready: s.lpAi.enabled && (await isAiFeatureReady("lp", s)), remaining: lpAiRemaining(s, used), provider, providerLabel: AI_PROVIDER_LABELS[provider], model };
    },
    generate: (input) => generateJson({ feature: "lp", ...input }),
    // サロンの管理画面は美容室。CMS モードは業種を問わない
    persona: async () => lpPersona((await getLpSettings()).businessKind, lpFeatures().alwaysOn ? "お店" : "美容室"),
  },

  data,

  site: lpSite,

  features: lpFeatures,
};
