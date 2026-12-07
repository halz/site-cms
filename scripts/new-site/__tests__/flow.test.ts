// 立ち上げの流れを、Turso と Vercel の API のまね(ローカルのサーバー)で通して確かめる
import { createServer, type Server } from "node:http";
import { mkdtempSync, readFileSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PassThrough, Writable } from "node:stream";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { runNewSite, type Options } from "../flow";
import { TerminalIo } from "../io";

type Req = { method: string; path: string; auth: string; body: unknown };
type MockState = {
  projects: Set<string>;
  dbs: Set<string>;
  groups: { name: string; locations: string[] }[];
  deployResult: "READY" | "ERROR";
  branchPatchWorks: boolean;
  productionBranch: string;
  misconfigured: boolean;
  repoAccess: boolean;
};

let server: Server;
let base = "";
let reqs: Req[] = [];
let state: MockState;

const send = (res: import("node:http").ServerResponse, status: number, body: unknown) => {
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(JSON.stringify(body));
};

beforeEach(async () => {
  reqs = [];
  state = { projects: new Set(["existing-shop"]), dbs: new Set(["taken-db"]), groups: [{ name: "default", locations: ["aws-ap-northeast-1"] }], deployResult: "READY", branchPatchWorks: true, productionBranch: "main", misconfigured: true, repoAccess: true };
  server = createServer((req, res) => {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      const url = new URL(req.url!, "http://x");
      const body = raw ? JSON.parse(raw) : undefined;
      const path = url.pathname;
      reqs.push({ method: req.method!, path: `${path}${url.search}`, auth: req.headers.authorization ?? "", body });
      const m = (method: string, re: RegExp) => req.method === method && path.match(re);
      let r: RegExpMatchArray | null;
      // ---- Turso ----
      if (path.startsWith("/turso")) {
        if (req.headers.authorization !== "Bearer turso-token") return send(res, 401, { error: "unauthorized" });
        const p = path.slice(6);
        if (m("GET", /^\/turso\/v1\/organizations$/)) return send(res, 200, [{ name: "halz", slug: "halz", type: "personal" }]);
        if ((r = p.match(/^\/v1\/organizations\/halz\/groups$/)) && req.method === "GET") return send(res, 200, { groups: state.groups });
        if (p === "/v1/locations") return send(res, 200, { locations: { "aws-us-east-1": "US East", "aws-ap-northeast-1": "Tokyo" } });
        if (p === "/v1/organizations/halz/groups" && req.method === "POST") {
          state.groups.push({ name: body.name, locations: [body.location] });
          return send(res, 200, { group: { name: body.name } });
        }
        if (p === "/v1/organizations/halz/databases" && req.method === "POST") {
          if (!state.groups.some((g) => g.name === body.group)) return send(res, 400, { error: "group not found" });
          if (state.dbs.has(body.name)) return send(res, 409, { error: `database with name ${body.name} already exists` });
          state.dbs.add(body.name);
          return send(res, 200, { database: { Name: body.name, Hostname: `${body.name}-halz.aws-ap-northeast-1.turso.io`, DbId: "db1" } });
        }
        if ((r = p.match(/^\/v1\/organizations\/halz\/databases\/([^/]+)$/))) {
          if (req.method === "DELETE") return state.dbs.delete(r[1]), send(res, 200, {});
          return state.dbs.has(r[1]) ? send(res, 200, { database: { Name: r[1], Hostname: `${r[1]}-halz.turso.io` } }) : send(res, 404, { error: "not found" });
        }
        if (p.match(/^\/v1\/organizations\/halz\/databases\/[^/]+\/auth\/tokens$/)) return send(res, 200, { jwt: "DB-JWT-SECRET-VALUE" });
        return send(res, 404, { error: "no route" });
      }
      // ---- Vercel ----
      if (req.headers.authorization !== "Bearer vercel-token") return send(res, 403, { error: { code: "forbidden", message: "no" } });
      const p = path.slice(7);
      if (p === "/v2/user") return send(res, 200, { user: { username: "halz", defaultTeamId: "team_1" } });
      if (p === "/v2/teams") return send(res, 200, { teams: [{ id: "team_1", slug: "yoshis-projects", name: "Yoshi" }] });
      if ((r = p.match(/^\/v9\/projects\/([^/]+)$/)) && req.method === "GET") {
        const name = r[1] === "prj_new" ? "new-shop" : r[1];
        if (!state.projects.has(name) && r[1] !== "prj_new") return send(res, 404, { error: { code: "not_found", message: "Project not found" } });
        return send(res, 200, { id: "prj_new", name, link: { type: "github", productionBranch: state.productionBranch } });
      }
      if (p === "/v11/projects" && req.method === "POST") {
        if (!state.repoAccess) return send(res, 400, { error: { code: "bad_request", message: "To link a GitHub repository, you need to install the GitHub integration first." } });
        state.projects.add(body.name);
        return send(res, 200, { id: "prj_new", name: body.name, link: { type: "github", productionBranch: "main" } });
      }
      if (p === "/v9/projects/prj_new/branch" && req.method === "PATCH") {
        if (!state.branchPatchWorks) return send(res, 404, { error: { code: "not_found", message: "no" } });
        state.productionBranch = body.branch;
        return send(res, 200, {});
      }
      if (p === "/v10/projects/prj_new/domains" && req.method === "POST") return send(res, 200, { name: body.name, verified: true, redirect: body.redirect ?? null });
      if (p === "/v9/projects/prj_new/domains" && req.method === "GET") return send(res, 200, { domains: [{ name: "new-shop-x1.vercel.app", verified: true }] });
      if ((r = p.match(/^\/v6\/domains\/([^/]+)\/config$/))) return send(res, 200, { misconfigured: state.misconfigured, recommendedIPv4: [{ rank: 1, value: ["216.198.79.1"] }], recommendedCNAME: [{ rank: 1, value: "abc.vercel-dns-017.com." }] });
      if (p === "/v13/deployments" && req.method === "POST") return send(res, 200, { id: "dpl_1", readyState: "QUEUED", inspectorUrl: "https://vercel.com/x/dpl_1" });
      if (p === "/v13/deployments/dpl_1") {
        const n = reqs.filter((q) => q.path.startsWith("/vercel/v13/deployments/dpl_1")).length;
        return send(res, 200, { id: "dpl_1", readyState: n < 2 ? "BUILDING" : state.deployResult });
      }
      return send(res, 404, { error: { code: "not_found", message: `no route ${p}` } });
    });
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const addr = server.address() as { port: number };
  base = `http://127.0.0.1:${addr.port}`;
});
afterEach(() => new Promise<void>((r) => server.close(() => r())));

type GitResult = { code: number; stdout: string; stderr: string };
const ORIGIN_OK: GitResult = { code: 0, stdout: "https://github.com/halz/site-cms.git\n", stderr: "" };

async function go(opts: Options, fetchSite?: (url: string) => Promise<{ status: number; text: string }>, origin: GitResult = ORIGIN_OK) {
  let out = "";
  const sink = new Writable({ write: (c, _e, cb) => ((out += c), cb()) });
  const io = new TerminalIo(false, sink);
  const sites: string[] = [];
  const code = await runNewSite(opts, {
    io,
    env: { TURSO_API_TOKEN: "turso-token", VERCEL_TOKEN: "vercel-token", NEW_SITE_TURSO_API: `${base}/turso`, NEW_SITE_VERCEL_API: `${base}/vercel` },
    pollMs: 1,
    runCmd: async (cmd) => (cmd === "git" ? origin : { code: 1, stdout: "", stderr: "" }),
    runInteractive: async () => 1,
    fetchSite: fetchSite ?? (async (url) => (sites.push(url), { status: 200, text: "<p>サイトの管理にログイン</p>" })),
  });
  return { code, out, sites };
}

const base0: Options = { name: "テスト店", project: "new-shop", branch: "feature/next-idea", noDomain: true };
const find = (method: string, path: string) => reqs.find((r) => r.method === method && r.path.startsWith(path));

describe("新しいお店の立ち上げ(API のまね)", () => {
  it("ドメインなし: DB を作り、環境変数つきのプロジェクト・本番ブランチ・デプロイまで進み、秘密を表示しない", async () => {
    const dir = mkdtempSync(join(tmpdir(), "new-site-"));
    const secretsOut = join(dir, "secrets.txt");
    const { code, out, sites } = await go({ ...base0, secretsOut });
    expect(code, out).toBe(0);

    const db = find("POST", "/turso/v1/organizations/halz/databases");
    expect(db?.body).toEqual({ name: "new-shop", group: "default" });
    expect(find("POST", "/turso/v1/organizations/halz/databases/new-shop/auth/tokens")?.path).toContain("expiration=never&authorization=full-access");

    const project = find("POST", "/vercel/v11/projects?teamId=team_1")!.body as { name: string; framework: string; gitRepository: unknown; environmentVariables: { key: string; value: string; target: string[]; type: string }[] };
    expect(project.name).toBe("new-shop");
    expect(project.framework).toBe("nextjs");
    expect(project.gitRepository).toEqual({ type: "github", repo: "halz/site-cms" });
    const env = Object.fromEntries(project.environmentVariables.map((e) => [e.key, e]));
    expect(Object.keys(env)).toEqual(["TURSO_DATABASE_URL", "TURSO_AUTH_TOKEN", "SESSION_SECRET", "GOD_PASSWORD", "ADMIN_PASSWORD", "CRON_SECRET"]);
    expect(env.APP_MODE).toBeUndefined();
    expect(env.TURSO_DATABASE_URL.value).toBe("libsql://new-shop-halz.aws-ap-northeast-1.turso.io");
    expect(env.TURSO_AUTH_TOKEN.value).toBe("DB-JWT-SECRET-VALUE");
    expect(project.environmentVariables.every((e) => e.target.join() === "production")).toBe(true);

    expect(find("PATCH", "/vercel/v9/projects/prj_new/branch")?.body).toEqual({ branch: "feature/next-idea" });
    expect(find("POST", "/vercel/v13/deployments")?.body).toEqual({ name: "new-shop", project: "prj_new", target: "production", gitSource: { type: "github", org: "halz", repo: "site-cms", ref: "feature/next-idea" } });
    expect(reqs.some((r) => r.path.includes("/domains") && r.method === "POST")).toBe(false);
    expect(sites).toEqual(["https://new-shop-x1.vercel.app/admin/login"]);

    // 秘密の値は画面に出さず、パスワードはファイルにだけ(権限 600)
    for (const secret of ["DB-JWT-SECRET-VALUE", env.GOD_PASSWORD.value, env.ADMIN_PASSWORD.value, env.SESSION_SECRET.value, env.CRON_SECRET.value, "turso-token", "vercel-token"]) expect(out).not.toContain(secret);
    const file = readFileSync(secretsOut, "utf8");
    expect(file).toContain(env.GOD_PASSWORD.value);
    expect(file).toContain(env.ADMIN_PASSWORD.value);
    expect(file).not.toContain("DB-JWT-SECRET-VALUE");
    expect(statSync(secretsOut).mode & 0o777).toBe(0o600);
    expect(out).toContain("https://new-shop-x1.vercel.app/admin");
    expect(out).toContain("サイトの管理にログイン");
    expect(env.GOD_PASSWORD.value).not.toBe(env.ADMIN_PASSWORD.value);
  });

  it("カスタムドメインあり: 追加し、www を転送、DNS に入れるレコードを表示する", async () => {
    const { code, out } = await go({ ...base0, noDomain: false, domains: "example.jp, www.example.jp" });
    expect(code, out).toBe(0);
    const added = reqs.filter((r) => r.method === "POST" && r.path.startsWith("/vercel/v10/projects/prj_new/domains")).map((r) => r.body);
    expect(added).toEqual([{ name: "example.jp" }, { name: "www.example.jp", redirect: "example.jp", redirectStatusCode: 308 }]);
    expect(out).toContain("example.jp: ドメインの管理画面(お名前.com など)で DNS に次を入れてください → A レコード ホスト名 @ 値 216.198.79.1");
    expect(out).toContain("CNAME レコード ホスト名 www 値 abc.vercel-dns-017.com.");
    expect(out).toContain("独自ドメイン(DNS の設定待ち): https://example.jp/");
  });

  it("DNS 設定済みのドメインは、そのまま使える", async () => {
    state.misconfigured = false;
    const { code, out } = await go({ ...base0, noDomain: false, domains: "example.jp" });
    expect(code, out).toBe(0);
    expect(out).toContain("✓ example.jp: DNS は設定済みです");
    expect(out).toContain("独自ドメイン: https://example.jp/");
  });

  it("本番ブランチが同じなら変えない", async () => {
    const { code, out } = await go({ ...base0, branch: "main" });
    expect(code, out).toBe(0);
    expect(find("PATCH", "/vercel/v9/projects/prj_new/branch")).toBeUndefined();
  });

  it("同じ名前のプロジェクトが Vercel にあれば、DB を作る前に止める", async () => {
    const { code, out } = await go({ ...base0, project: "existing-shop" });
    expect(code).toBe(1);
    expect(out).toContain("プロジェクト existing-shop がもうあります");
    expect(reqs.some((r) => r.path.startsWith("/turso"))).toBe(false);
  });

  it("同じ名前の DB: --reuse-db なら使い、無ければ止める", async () => {
    const stop = await go({ ...base0, db: "taken-db" });
    expect(stop.code).toBe(1);
    expect(stop.out).toContain("--reuse-db");
    expect(find("POST", "/vercel/v11/projects")).toBeUndefined();
    reqs = [];
    const reuse = await go({ ...base0, db: "taken-db", reuseDb: true });
    expect(reuse.code, reuse.out).toBe(0);
    expect(reuse.out).not.toContain("Turso の DB: halz/taken-db");
  });

  it("グループが無ければ東京に作る", async () => {
    state.groups = [];
    const { code, out } = await go(base0);
    expect(code, out).toBe(0);
    expect(find("POST", "/turso/v1/organizations/halz/groups")?.body).toEqual({ name: "default", location: "aws-ap-northeast-1" });
  });

  it("本番ブランチを API で変えられなければ、画面での変え方を表示して続ける", async () => {
    state.branchPatchWorks = false;
    const { code, out } = await go(base0);
    expect(code, out).toBe(0);
    expect(out).toContain("Branch Tracking を feature/next-idea にしてください");
  });

  it("GitHub につなげないときは直し方を表示し、作ったものを伝える", async () => {
    state.repoAccess = false;
    const { code, out } = await go(base0);
    expect(code).toBe(1);
    expect(out).toContain("https://github.com/apps/vercel/installations/select_target");
    expect(out).toContain("Turso の DB: halz/new-shop");
  });

  it("デプロイが失敗したらログの場所を表示する", async () => {
    state.deployResult = "ERROR";
    const { code, out } = await go(base0);
    expect(code).toBe(1);
    expect(out).toContain("デプロイが失敗しました(ERROR)");
    expect(out).toContain("https://vercel.com/x/dpl_1");
    expect(out).toContain("Vercel のプロジェクト: new-shop");
  });

  it("ログイン画面を確かめる: 文言が出れば確認済み・出なければ知らせる・ログイン保護なら知らせる", async () => {
    expect((await go(base0, async () => ({ status: 200, text: "サイトの管理にログイン" }))).out).toContain("確認: ログイン画面に「サイトの管理にログイン」と出ました");
    reqs = [];
    state.projects.delete("new-shop");
    state.dbs.delete("new-shop");
    expect((await go(base0, async () => ({ status: 200, text: "別の画面" }))).out).toContain("を開けませんでした");
    reqs = [];
    state.projects.delete("new-shop");
    state.dbs.delete("new-shop");
    expect((await go(base0, async () => ({ status: 401, text: "" }))).out).toContain("ログイン保護");
  });

  it("引数が足りないとき(--yes)は、どの引数が要るかを伝える", async () => {
    const { code, out } = await go({ noDomain: true });
    expect(code).toBe(1);
    expect(out).toContain("--name");
    expect(out).not.toContain("--mode");
  });

  describe("リポジトリの決め方(既定値は持たない)", () => {
    const notCalled = () => expect(reqs).toEqual([]);
    it("git の origin が取れないときは、外部の API を呼ぶ前に止めて --repo を求める", async () => {
      const { code, out } = await go(base0, undefined, { code: 128, stdout: "", stderr: "fatal: No such remote 'origin'" });
      expect(code).toBe(1);
      expect(out).toContain("--repo owner/repo");
      notCalled();
    });
    it("origin の URL を解析できないときも、止めて --repo を求める", async () => {
      const { code, out } = await go(base0, undefined, { code: 0, stdout: "\n", stderr: "" });
      expect(code).toBe(1);
      expect(out).toContain("--repo owner/repo");
      notCalled();
    });
    it("--repo が origin より優先される。形がおかしい --repo は止める", async () => {
      const ok = await go({ ...base0, repo: "acme/other-cms" }, undefined, { code: 0, stdout: "https://github.com/halz/site-cms.git\n", stderr: "" });
      expect(ok.code, ok.out).toBe(0);
      const project = find("POST", "/vercel/v11/projects")!.body as { gitRepository: unknown };
      expect(project.gitRepository).toEqual({ type: "github", repo: "acme/other-cms" });
      expect(find("POST", "/vercel/v13/deployments")?.body).toMatchObject({ gitSource: { org: "acme", repo: "other-cms" } });

      reqs = [];
      const bad = await go({ ...base0, repo: "not-a-repo" });
      expect(bad.code).toBe(1);
      expect(bad.out).toContain("owner/repo");
      notCalled();
    });
  });

  it("トークンが使えないときは止める", async () => {
    let out = "";
    const io = new TerminalIo(false, new Writable({ write: (c, _e, cb) => ((out += c), cb()) }));
    const code = await runNewSite(base0, { io, env: { TURSO_API_TOKEN: "wrong", VERCEL_TOKEN: "vercel-token", NEW_SITE_TURSO_API: `${base}/turso`, NEW_SITE_VERCEL_API: `${base}/vercel` }, pollMs: 1, runCmd: async (cmd) => (cmd === "git" ? ORIGIN_OK : { code: 0, stdout: "", stderr: "" }) });
    expect(code).toBe(1);
    expect(out).toContain("Turso の組織の確認に失敗しました");
  });

  it("対話: 質問に順に答えると最後まで進み、自分で入れたパスワードは表示しない", async () => {
    const answers = ["テスト店", "new-shop", "feature/next-idea", "y", "", "", "2", "short", "abcdefghijkl", "abcdefghijkl", "y", "example.jp", "2"];
    const input = new PassThrough();
    let out = "";
    const asked: string[] = [];
    const sink = new Writable({
      write: (c, _e, cb) => {
        out += c;
        const text = String(c);
        if (/: $/.test(text)) {
          asked.push(text.trim());
          setImmediate(() => input.write(`${answers.shift() ?? ""}\n`));
        }
        cb();
      },
    });
    const io = new TerminalIo(true, sink, input);
    const code = await runNewSite({}, {
      io,
      env: { TURSO_API_TOKEN: "turso-token", VERCEL_TOKEN: "vercel-token", NEW_SITE_TURSO_API: `${base}/turso`, NEW_SITE_VERCEL_API: `${base}/vercel` },
      pollMs: 1,
      runCmd: async (cmd) => (cmd === "git" ? { code: 0, stdout: "git@github.com:halz/site-cms.git", stderr: "" } : { code: 1, stdout: "", stderr: "" }),
      fetchSite: async () => ({ status: 200, text: "サイトの管理にログイン" }),
    });
    io.close();
    expect(code, out).toBe(0);
    expect(answers).toEqual([]);
    expect(out).toContain("12 文字以上にしてください");
    const env = Object.fromEntries((find("POST", "/vercel/v11/projects")!.body as { environmentVariables: { key: string; value: string }[] }).environmentVariables.map((e) => [e.key, e.value]));
    expect(env.ADMIN_PASSWORD).toBe("abcdefghijkl");
    expect(env.APP_MODE).toBeUndefined();
    expect(out).not.toContain("abcdefghijkl");
    expect(out).toContain(`オーナー(Godmode): ${env.GOD_PASSWORD}`);
    expect(out).not.toContain("DB-JWT-SECRET-VALUE");
    expect(find("POST", "/vercel/v10/projects/prj_new/domains")?.body).toEqual({ name: "example.jp" });
    expect(find("POST", "/vercel/v13/deployments")).toBeDefined();
  });
});
