import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

// ---- LP(将来の CMS。src/lp)とサロンの管理画面の境界 ----
// LP を別のアプリへ切り出せるように、読み込んでよい向きを決めている(くわしくは src/lp/core/ports.ts)。
// LP のルート(画面の入口)は src/app に残し、LP の側として扱う
const LP_SHELLS = ["src/app/lp-editor/**", "src/app/lp-preview/**", "src/app/site/**", "src/app/site-assets/**", "src/app/(app)/lp/**"];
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
    // 3. core は純粋な処理だけ(画面・サーバー・DB・サロンの機能を読まない)
    name: "lp/core-is-pure",
    files: ["src/lp/core/**/*.ts"],
    rules: restrict("^(@/(?!lp/core/)|react($|/)|react-dom($|/)|next($|/)|drizzle-orm($|/)|server-only$)", "src/lp/core は純粋な処理だけを置きます(画面・サーバー・DB・サロンの機能を読みません)"),
  },
];

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  ...lpBoundaries,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
