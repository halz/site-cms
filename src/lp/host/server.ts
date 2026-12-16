import "server-only";
import { and, eq, gte } from "drizzle-orm";
import { cookies } from "next/headers";
import { db } from "@/db/client";
import { auditLogs } from "@/db/schema";
import { generateJson } from "@/lib/ai/client";
import { getAiSettings, isAiFeatureReady } from "@/lib/ai/settings";
import { auditActor, isGodMode } from "@/lib/auth";
import { countLpAiThisMonth } from "@/lib/data/ai-usage";
import { audit } from "@/lib/data/audit";
import { AI_PROVIDER_LABELS, lpAiRemaining } from "@/lib/domain/ai";
import { mayEditLp, mayPublishLp } from "@/lib/domain/permissions";
import { readSession, signForPurpose } from "@/lib/session";
import { getFavicon, getFaviconVersion, getPermissionSettings } from "@/lib/settings";
import { lpPersona } from "@/lp/core/doc";
import type { LpHost } from "@/lp/core/ports";
import { getLpSettings } from "@/lp/server/settings";
import { fakeAiGenerate, isFakeAiEnabled } from "./ai-fake";
import { data } from "./data";
import { getConn, getMycrmActive } from "@/lib/mycrm/store";
import { lpFeaturesFor } from "./features";
import { lpSite } from "./site";

// 差し込み口の実装(このアプリに組み込むときのもの)。
// LP のコードのうち、アプリの機能("@/lib/…" など)を読んでよいのは、この host フォルダだけ(ESLint で確かめる)。
// 形の決まりは src/lp/core/ports.ts

export const lpHost: LpHost = {
  auth: {
    /** Godmode は機能がオンなら全部。スタッフは「設定 → 権限」で許可されたものだけ */
    async access() {
      const store = await cookies();
      const [sess, p, s] = await Promise.all([readSession((n) => store.get(n)?.value), getPermissionSettings(), getLpSettings()]);
      const role = sess?.role ?? null;
      let edit = mayEditLp(role, p, s.enabled);
      let publish = mayPublishLp(role, p, s.enabled);
      // MyCRM の枠の中から入った人だけに効く許可(Godmode が連携の設定で決める)。共通パスワードのスタッフ(via = session)には効かない。呼ぶたびに、いまの設定を読む
      if (sess?.via === "embed" && s.enabled) {
        const c = await getConn();
        if (c?.enabled && c.embed) {
          edit = edit || c.embedEdit;
          publish = publish || c.embedPublish;
        }
      }
      return { enabled: s.enabled, edit, publish, view: edit || publish };
    },
    actor: () => auditActor(),
    isProvider: () => isGodMode(),
    sign: (purpose, data) => signForPurpose(purpose, data),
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
      // 偽の AI(テスト用。サーバー起動時の環境変数 LP_AI_FAKE=1 のときだけ。host/ai-fake.ts)は、接続先の認証情報が無くても「使える」とする。月の上限・オン/オフの設定は本物と同じ
      const ready = s.lpAi.enabled && (isFakeAiEnabled() || (await isAiFeatureReady("lp", s)));
      return { ready, remaining: lpAiRemaining(s, used), provider, providerLabel: AI_PROVIDER_LABELS[provider], model };
    },
    generate: (input) => (isFakeAiEnabled() ? fakeAiGenerate<never>(input) : generateJson({ feature: "lp", ...input })),
    // サイトの設定の業種。空のときは業種を決めつけず「お店」とする
    persona: async () => lpPersona((await getLpSettings()).businessKind, "お店"),
  },

  data,

  icon: {
    version: () => getFaviconVersion().catch(() => null),
    async image() {
      const f = await getFavicon().catch(() => null);
      return f ? { contentType: "image/png", data: new Uint8Array(Buffer.from(f.data, "base64")), version: f.updatedAt } : null;
    },
  },

  site: lpSite,

  features: async () => lpFeaturesFor(await getMycrmActive() !== null),
};
