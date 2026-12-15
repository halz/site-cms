// 手元の確認用の宛先(http://localhost など)を許すかどうか。本番ビルド(NODE_ENV=production)では、ほかの環境変数が何であっても必ず許さない
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { allowLocalTargets } from "../client";

const NODE_ENVS = ["production", "development", "test", undefined, "", "staging", "Production", "PRODUCTION"] as const;
const FAKES = [undefined, "", "0", "1", "true"] as const;
const VERCELS = [undefined, "1"] as const;
const VERCEL_ENVS = [undefined, "production", "preview", "development"] as const;

describe("allowLocalTargets: NODE_ENV × LP_AI_FAKE × VERCEL × VERCEL_ENV", () => {
  it("NODE_ENV=production のとき、ほかが何でも false(全組み合わせ)", () => {
    let n = 0;
    for (const fake of FAKES)
      for (const vercel of VERCELS)
        for (const vercelEnv of VERCEL_ENVS) {
          const env = { NODE_ENV: "production", LP_AI_FAKE: fake, VERCEL: vercel, VERCEL_ENV: vercelEnv };
          expect(allowLocalTargets(env), JSON.stringify(env)).toBe(false);
          n++;
        }
    expect(n).toBe(FAKES.length * VERCELS.length * VERCEL_ENVS.length);
  });

  it("NODE_ENV が決まっていない・知らない値のときも false(閉じる側に倒す)", () => {
    for (const nodeEnv of [undefined, "", "staging", "Production", "PRODUCTION"])
      for (const fake of FAKES)
        for (const vercel of VERCELS)
          for (const vercelEnv of VERCEL_ENVS) {
            const env = { NODE_ENV: nodeEnv, LP_AI_FAKE: fake, VERCEL: vercel, VERCEL_ENV: vercelEnv };
            expect(allowLocalTargets(env), JSON.stringify(env)).toBe(false);
          }
  });

  it("development と test のときだけ true で、ほかの環境変数には左右されない", () => {
    for (const nodeEnv of ["development", "test"])
      for (const fake of FAKES)
        for (const vercel of VERCELS)
          for (const vercelEnv of VERCEL_ENVS) {
            const env = { NODE_ENV: nodeEnv, LP_AI_FAKE: fake, VERCEL: vercel, VERCEL_ENV: vercelEnv };
            expect(allowLocalTargets(env), JSON.stringify(env)).toBe(true);
          }
  });

  it("引数を省くと process.env を見る(本番のとき false)", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("LP_AI_FAKE", "1");
    expect(allowLocalTargets()).toBe(false);
    vi.unstubAllEnvs();
  });

  it("NODE_ENV の全値の一覧(production だけが全部 false)", () => {
    const rows = NODE_ENVS.map((nodeEnv) => FAKES.some((fake) => allowLocalTargets({ NODE_ENV: nodeEnv, LP_AI_FAKE: fake })));
    expect(rows).toEqual([false, true, true, false, false, false, false, false]);
  });
});

describe("製品のコードに、手元の例外の入口が無い", () => {
  const root = path.resolve(__dirname, "../../../..");
  const walk = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) return e.name === "__tests__" ? [] : walk(p);
      return /\.(ts|tsx)$/.test(e.name) && !/\.test\.tsx?$/.test(e.name) ? [p] : [];
    });
  const code = (rel: string) => readFileSync(path.join(root, rel), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");

  it("src/lib/mycrm と設定の画面の処理は、LP_AI_FAKE を読まない(コメントを除く)", () => {
    const files = [...walk(path.join(root, "src/lib/mycrm")), path.join(root, "src/app/admin/(app)/settings/mycrm/actions.ts"), path.join(root, "src/app/api/auth/mycrm/embed/route.ts")];
    expect(files.length).toBeGreaterThan(5);
    for (const f of files) expect(code(path.relative(root, f)), f).not.toMatch(/LP_AI_FAKE/);
  });

  it("手元の別名(.localhost / .test)を接続先に替える仕組みは、製品のコードに無い", () => {
    for (const f of walk(path.join(root, "src/lib/mycrm"))) {
      const c = code(path.relative(root, f));
      expect(c, f).not.toMatch(/loopbackForLocalName|isLocalAlias/);
    }
  });

  it("テスト用の差し替え(net-preload)を、製品のコードは読み込まない", () => {
    for (const f of walk(path.join(root, "src"))) expect(code(path.relative(root, f)), f).not.toMatch(/net-preload/);
  });
});
