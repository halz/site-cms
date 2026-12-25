import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

// ---- LP(将来の CMS。src/lp)とサロンの管理画面の境界 ----
// LP を別のアプリへ切り出せるように、読み込んでよい向きを決めている(くわしくは src/lp/core/ports.ts)。
// LP のルート(画面の入口)は src/app に残し、LP の側として扱う
const LP_SHELLS = ["src/app/admin/lp-editor/**", "src/app/admin/lp-preview/**", "src/app/site/**", "src/app/site-assets/**", "src/app/site-seo/**", "src/app/admin/(app)/lp/**"];
const IMPURE = "react($|/)|react-dom($|/)|next($|/)|drizzle-orm($|/)|server-only$";
const restrict = (regex, message) => ({ "no-restricted-imports": ["error", { patterns: [{ regex, message }] }] });

const lpBoundaries = [
  {
    // 1. サロンの側は、LP の入口(@/lp/public・@/lp/public-edge)だけを使う
    name: "lp/host-app-uses-public-only",
    files: ["src/**/*.{ts,tsx,mts}"],
    ignores: ["src/lp/**", ...LP_SHELLS],
    rules: restrict("^@/lp/(?!public(-edge)?$)", "LP の外からは @/lp/public(純粋な関数・型は @/lp/public-edge)だけを使います"),
  },
  {
    // 2. LP の側は、サロンの機能を直接読まない(src/lp/host を通す)
    name: "lp/lp-uses-host-port-only",
    files: ["src/lp/**/*.{ts,tsx}", ...LP_SHELLS],
    ignores: ["src/lp/host/**", "src/lp/core/**"],
    rules: restrict("^@/(?!lp/)", "LP の中からサロンの機能を直接読みません。src/lp/host(差し込み口)を通します"),
  },
  {
    // 3. core は純粋な処理だけ(画面・サーバー・DB・サロンの機能を読まない)。セクションの定義(defs.ts・def.ts)は読んでよい
    name: "lp/core-is-pure",
    files: ["src/lp/core/**/*.ts"],
    ignores: ["src/lp/core/**/__tests__/**"],
    rules: restrict("^(@/(?!lp/(core/|sections/(defs$|.*/def$)))|" + IMPURE + ")", "src/lp/core は純粋な処理だけを置きます(画面・サーバー・DB・サロンの機能を読みません)"),
  },
  {
    // 3'. セクションの定義(def.ts・defs.ts)も純粋な処理だけ。表示(view.tsx)・編集フォーム(fields.tsx)・zod(ai-schema.ts)を読まない
    name: "lp/section-defs-are-pure",
    files: ["src/lp/sections/**/def.ts", "src/lp/sections/defs.ts"],
    rules: restrict("^(@/(?!lp/core/)|\\.{1,2}/(?!.*/def$)|zod($|/)|" + IMPURE + ")", "セクションの定義(def.ts)は純粋な処理だけを置きます(画面の部品・zod・サーバーの処理を読みません)"),
  },
  {
    // 4. セクションの表示(view.tsx)と共通部品は、ブラウザ専用の部品("use client")にしない。
    //    お店のデータを受け取るので、ブラウザ専用にすると、そのデータがまるごと公開ページの HTML に載ってしまう。
    //    ブラウザで動かしたい部分は、サーバーで必要な値だけを決めてから渡す(ヘッダーの headerView と同じやり方)
    name: "lp/section-views-are-not-client-components",
    files: ["src/lp/sections/**/view.tsx", "src/lp/sections/views.tsx", "src/lp/ui/section-kit.tsx", "src/lp/ui/google-reviews.tsx", "src/lp/ui/lp-view.tsx"],
    rules: {
      "no-restricted-syntax": ["error", { selector: "ExpressionStatement[directive='use client']", message: "セクションの表示は \"use client\" にしません(お店のデータがまるごと公開ページの HTML に載るため)" }],
    },
  },
];

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  ...lpBoundaries,
  {
    // 実ブラウザのテスト(Playwright)。フィクスチャの引数 use は React のフックではない
    name: "browser-tests",
    files: ["tests/browser/**/*.{ts,mts}"],
    rules: { "react-hooks/rules-of-hooks": "off" },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    "test-results/**",
    "playwright-report/**",
  ]),
]);

export default eslintConfig;
