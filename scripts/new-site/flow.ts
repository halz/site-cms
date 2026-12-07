// 新しいお店を立ち上げる流れ: 基本 → Vercel にログイン → Turso の DB → パスワード → Vercel のプロジェクト → ドメイン → デプロイ → 確認
// 秘密の値(DB のトークン・パスワード・トークン)は、画面にもログにも出さない。パスワードは最後に 1 回だけ(または --secrets-out のファイルへ)
import { spawn } from "node:child_process";
import { writeFileSync } from "node:fs";
import { FetchTransport, run, VERCEL_CLI, VercelCliTransport, type ApiError, type ApiResult, type Transport } from "./api";
import type { Io } from "./io";
import { dnsRecordFor, domainRedirects, generatePassword, generateSecret, LOGIN_MARK, parseDomains, projectNameProblem, repoFromRemote, siteEnv, suggestProjectName, type Mode, type SiteSecrets } from "./plan";
import { tokyoLocation, Turso } from "./turso";
import { Vercel, type VercelProject } from "./vercel";

export type Options = {
  name?: string;
  project?: string;
  mode?: Mode;
  branch?: string;
  repo?: string;
  tursoOrg?: string;
  tursoGroup?: string;
  db?: string;
  reuseDb?: boolean;
  vercelTeam?: string;
  domains?: string;
  noDomain?: boolean;
  secretsOut?: string;
  dryRun?: boolean;
};

export type Deps = {
  io: Io;
  env: Record<string, string | undefined>;
  /** デプロイの状態を読む間隔(ミリ秒) */
  pollMs?: number;
  /** できあがったサイトを開く(テストではまねに差し替える) */
  fetchSite?: (url: string) => Promise<{ status: number; text: string }>;
  /** 外部のコマンド(turso・vercel・git)を動かす */
  runCmd?: typeof run;
  /** 人が操作するコマンド(ブラウザでのログイン)を、端末につないで動かす */
  runInteractive?: (cmd: string, args: string[]) => Promise<number>;
};

class Stop extends Error {}

const TURSO_API = "https://api.turso.tech";
const VERCEL_API = "https://api.vercel.com";
const DEFAULT_REPO = "halz/Reta-Hairsalon";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const describe = (e: ApiError) => `${e.message || e.code}${e.status ? `(${e.status})` : ""}`;

function must<T>(r: ApiResult<T>, what: string): T {
  if (r.ok) return r.data;
  throw new Stop(`${what}に失敗しました: ${describe(r.error)}`);
}

function interactiveRunner(cmd: string, args: string[]): Promise<number> {
  return new Promise((resolve) => {
    const child = spawn(cmd, args, { stdio: "inherit", shell: process.platform === "win32" });
    child.on("error", () => resolve(-1));
    child.on("close", (code) => resolve(code ?? -1));
  });
}

async function defaultFetchSite(url: string) {
  const res = await fetch(url, { redirect: "follow" });
  return { status: res.status, text: await res.text() };
}

export async function run_(opts: Options, deps: Deps): Promise<number> {
  const { io, env } = deps;
  const runCmd = deps.runCmd ?? run;
  const runInteractive = deps.runInteractive ?? interactiveRunner;
  const pollMs = deps.pollMs ?? 5000;
  const created: string[] = [];
  let createdDb: { turso: Turso; org: string; name: string } | null = null;
  let project: VercelProject | null = null;

  try {
    // ---- 0. 基本 ----
    io.step("1/7 基本");
    const name = await io.ask("お店の名前(表示用。あとで管理画面で変えられます)", { default: opts.name ?? opts.project, flag: "--name" });
    const projectName = await io.ask("プロジェクト名(URL の一部になります。英小文字・数字・ハイフン)", {
      default: opts.project ?? (suggestProjectName(name) || undefined),
      validate: projectNameProblem,
      flag: "--project",
    });
    const mode = await io.choose<Mode>(
      "アプリのモード",
      [
        { value: "cms", label: "CMS モード(ホームページの作成と公開だけ)" },
        { value: "salon", label: "サロン版(予約・会計・顧客なども使う)" },
      ],
      { default: opts.mode ?? (io.interactive ? "cms" : undefined), flag: "--mode cms|salon" },
    );
    const branch = await io.ask("デプロイするブランチ", { default: opts.branch ?? "main", flag: "--branch" });
    const remote = await runCmd("git", ["remote", "get-url", "origin"]);
    const repo = opts.repo ?? (remote.code === 0 ? repoFromRemote(remote.stdout) : null) ?? DEFAULT_REPO;
    const [repoOrg, repoName] = repo.split("/");
    io.log(`  お店: ${name} / プロジェクト: ${projectName} / モード: ${mode === "cms" ? "CMS" : "サロン版"} / ブランチ: ${branch} / GitHub: ${repo}`);
    if (!(await io.confirm("この内容で始めますか?", { default: true }))) throw new Stop("中止しました");

    // ---- 1. Vercel にログイン・チーム・名前の確認(DB を作る前に、名前が使えるかを確かめる) ----
    io.step("2/7 Vercel にログイン");
    const vercel = new Vercel(await vercelTransport());
    const me = must(await vercel.user(), "Vercel のアカウントの確認");
    io.log(`  ログイン中: ${me.user.username}`);
    const teamsRes = await vercel.teams();
    const teams = teamsRes.ok ? teamsRes.data.teams : [];
    const teamChoices = [...teams.map((t) => ({ value: t.id, label: `${t.name ?? t.slug}(${t.slug})` })), ...(teams.length ? [] : [{ value: "personal", label: `個人のアカウント(${me.user.username})` }])];
    const wanted = opts.vercelTeam ? teams.find((t) => t.id === opts.vercelTeam || t.slug === opts.vercelTeam)?.id ?? (opts.vercelTeam === "personal" ? "personal" : undefined) : undefined;
    if (opts.vercelTeam && !wanted) throw new Stop(`Vercel のチーム ${opts.vercelTeam} が見つかりません(${teams.map((t) => t.slug).join(", ") || "チームなし"})`);
    const teamId = await io.choose("Vercel のチーム", teamChoices, { default: wanted ?? me.user.defaultTeamId ?? teamChoices[0]?.value, flag: "--vercel-team" });
    vercel.setTeam(teamId === "personal" ? null : teamId);
    const existing = await vercel.project(projectName);
    if (existing.ok) throw new Stop(`Vercel にプロジェクト ${projectName} がもうあります。別の名前にしてください(既存のお店には触れません)`);
    if (existing.error.status !== 404) throw new Stop(`Vercel のプロジェクトの確認に失敗しました: ${describe(existing.error)}`);

    // ---- 2. Turso の DB ----
    io.step("3/7 Turso の DB");
    const turso = new Turso(await tursoTransport());
    const orgs = must(await turso.orgs(), "Turso の組織の確認");
    if (!orgs.length) throw new Stop("Turso の組織が見つかりません");
    const org = await io.choose(
      "Turso の組織",
      orgs.map((o) => ({ value: o.slug, label: `${o.name}(${o.slug})` })),
      { default: opts.tursoOrg ?? orgs.find((o) => o.type === "personal")?.slug ?? orgs[0].slug, flag: "--turso-org" },
    );
    if (opts.tursoOrg && !orgs.some((o) => o.slug === opts.tursoOrg)) throw new Stop(`Turso の組織 ${opts.tursoOrg} が見つかりません`);
    const groups = must(await turso.groups(org), "Turso のグループの確認").groups ?? [];
    let group: string;
    if (opts.tursoGroup) {
      if (!groups.some((g) => g.name === opts.tursoGroup)) throw new Stop(`Turso のグループ ${opts.tursoGroup} が見つかりません`);
      group = opts.tursoGroup;
    } else if (groups.length) {
      group = await io.choose(
        "DB を置くグループ(場所)",
        groups.map((g) => ({ value: g.name, label: `${g.name}(${(g.locations ?? [g.primary]).filter(Boolean).join(", ")})` })),
        { default: groups.find((g) => g.name === "default")?.name ?? groups[0].name, flag: "--turso-group" },
      );
    } else {
      const locations = must(await turso.locations(), "Turso の場所の一覧").locations;
      const tokyo = tokyoLocation(locations);
      const location = await io.choose(
        "DB を置く場所",
        Object.entries(locations).map(([code, label]) => ({ value: code, label: `${label}(${code})` })),
        { default: tokyo ?? Object.keys(locations)[0] },
      );
      io.log(`  グループ default を ${location} に作ります`);
      must(await turso.createGroup(org, "default", location), "Turso のグループの作成");
      group = "default";
    }
    let dbName = await io.ask("DB の名前", { default: opts.db ?? projectName, validate: projectNameProblem, flag: "--db" });
    let db = await turso.createDb(org, dbName, group);
    while (!db.ok && db.error.status === 409) {
      const reuse = opts.reuseDb || (await io.confirm(`Turso に DB ${dbName} がもうあります。この DB を使いますか?(中身はそのまま使います)`, { default: false, flag: "--reuse-db" }));
      if (reuse) {
        db = await turso.getDb(org, dbName);
        break;
      }
      if (!io.interactive) throw new Stop(`Turso に DB ${dbName} がもうあります。--db で別の名前にするか、--reuse-db でその DB を使ってください`);
      dbName = await io.ask("別の DB の名前", { validate: projectNameProblem });
      db = await turso.createDb(org, dbName, group);
    }
    const database = must(db, "Turso の DB の作成").database;
    if (!opts.reuseDb && db.ok) {
      createdDb = { turso, org, name: dbName };
      created.push(`Turso の DB: ${org}/${dbName}`);
    }
    const dbUrl = `libsql://${database.Hostname}`;
    const dbToken = must(await turso.createDbToken(org, dbName), "Turso の DB のトークンの作成").jwt;
    io.log(`  DB: ${dbUrl}(トークンは Vercel の環境変数にだけ入れます)`);

    // ---- 3. パスワードと秘密の値 ----
    io.step("4/7 パスワード");
    const god = await password("オーナー(Godmode)のパスワード");
    const admin = await password("スタッフのパスワード");
    if (god.value === admin.value) throw new Stop("オーナーとスタッフのパスワードは別の値にしてください");
    const secrets: SiteSecrets = { godPassword: god.value, adminPassword: admin.value, sessionSecret: generateSecret(), cronSecret: generateSecret() };

    if (opts.dryRun) {
      io.step("確認だけ(--dry-run)");
      io.log(`  Vercel のプロジェクト ${projectName} を作り、環境変数 ${siteEnv({ mode, dbUrl, dbToken, secrets }).map((e) => e.key).join("・")} を入れます`);
      if (createdDb) io.log("  (--dry-run でも DB は作りました。要らなければ Turso の画面で消してください)");
      return 0;
    }

    // ---- 4. Vercel のプロジェクト ----
    io.step("5/7 Vercel のプロジェクト");
    const createdProject = await vercel.createProject({ name: projectName, repo, env: siteEnv({ mode, dbUrl, dbToken, secrets }) });
    if (!createdProject.ok) {
      if (/repo|git|github|install/i.test(`${createdProject.error.code} ${createdProject.error.message}`))
        io.log(`  Vercel の GitHub アプリが ${repo} にアクセスできないようです。https://github.com/apps/vercel/installations/select_target でリポジトリへのアクセスを許可してから、もう一度実行してください`);
      throw new Stop(`Vercel のプロジェクトの作成に失敗しました: ${describe(createdProject.error)}`);
    }
    project = createdProject.data;
    created.push(`Vercel のプロジェクト: ${project.name}`);
    io.log(`  プロジェクト ${project.name} を作り、環境変数を Production に入れました`);
    await ensureProductionBranch(vercel, project, branch);

    // ---- 5. カスタムドメイン ----
    io.step("6/7 カスタムドメイン");
    const domains = await askDomains();
    const pending: string[] = [];
    if (!domains.length) io.log("  カスタムドメインなし: Vercel の URL(○○.vercel.app)で続けます");
    else {
      const redirects = domainRedirects(domains);
      for (const d of domains) {
        const added = await vercel.addDomain(project.id, d, redirects.get(d));
        if (!added.ok) {
          io.log(`  ✗ ${d}: 追加できませんでした(${describe(added.error)})。ほかのプロジェクトで使っていないか確かめてください`);
          continue;
        }
        created.push(`ドメイン: ${d}${redirects.has(d) ? ` → ${redirects.get(d)} へ転送` : ""}`);
        for (const v of added.data.verification ?? []) io.log(`  ${d} の持ち主の確認: ${v.type} レコード ${v.domain} = ${v.value}`);
      }
      pending.push(...(await dnsStatus(vercel, project.id, domains)));
      while (pending.length && io.interactive) {
        const next = await io.choose("DNS の設定", [
          { value: "check", label: "設定したので、もう一度確かめる" },
          { value: "later", label: "あとで設定する(このまま続ける。設定すると自動で使えるようになります)" },
        ]);
        if (next === "later") break;
        for (const d of pending) await vercel.verifyDomain(project.id, d);
        pending.splice(0, pending.length, ...(await dnsStatus(vercel, project.id, pending)));
      }
    }

    // ---- 6. デプロイ ----
    io.step("7/7 デプロイ");
    const dep = must(await vercel.deploy({ project, org: repoOrg, repo: repoName, ref: branch }), "デプロイの開始");
    io.log(`  ${branch} をデプロイしています(数分かかります)${dep.inspectorUrl ? `: ${dep.inspectorUrl}` : ""}`);
    let state = dep.readyState ?? "QUEUED";
    let last = "";
    const deadline = Date.now() + 25 * 60_000;
    while (!["READY", "ERROR", "CANCELED"].includes(state)) {
      if (Date.now() > deadline) throw new Stop("デプロイが 25 分たっても終わりません。Vercel の画面で状態を確かめてください");
      await sleep(pollMs);
      const d = await vercel.deployment(dep.id);
      if (d.ok) state = d.data.readyState ?? state;
      if (state !== last) io.log(`  状態: ${state}`);
      last = state;
    }
    if (state !== "READY") throw new Stop(`デプロイが失敗しました(${state})。ビルドのログ: ${dep.inspectorUrl ?? "Vercel の画面 → Deployments"}`);

    const domainsRes = await vercel.domains(project.id);
    const all = domainsRes.ok ? domainsRes.data.domains.map((d) => d.name) : [];
    const vercelHost = all.find((d) => d.endsWith(".vercel.app")) ?? `${project.name}.vercel.app`;
    const siteUrl = `https://${vercelHost}`;

    // ---- 7. 確かめる ----
    const check = await verifySite(`${siteUrl}/admin/login`, mode);
    io.log(`  ${check}`);

    // ---- まとめ ----
    io.step("できあがり");
    io.log(`  管理画面: ${siteUrl}/admin(オーナーのパスワードでログイン)`);
    io.log(`  サイト  : ${siteUrl}/(LP を「ホーム」に指定して公開すると出ます。それまでは管理画面へ移ります)`);
    const ready = domains.filter((d) => !pending.includes(d));
    for (const d of ready) io.log(`  独自ドメイン: https://${d}/`);
    for (const d of pending) io.log(`  独自ドメイン(DNS の設定待ち): https://${d}/`);
    io.log("  作ったもの:");
    for (const c of created) io.log(`    - ${c}`);
    io.log("  次にすること: docs/cms-deploy.md の「4. 最初のログインと設定」");
    deliverPasswords(siteUrl, { god, admin });
    return 0;
  } catch (e) {
    const msg = e instanceof Stop || e instanceof Error ? e.message : String(e);
    io.log(`\n✗ ${msg}`);
    if (created.length) {
      io.log("  ここまでに作ったもの:");
      for (const c of created) io.log(`    - ${c}`);
    }
    if (createdDb && !project && io.interactive && (await io.confirm(`作った Turso の DB ${createdDb.name} を消しますか?`, { default: false }))) {
      const del = await createdDb.turso.deleteDb(createdDb.org, createdDb.name);
      io.log(del.ok ? "  DB を消しました" : `  DB を消せませんでした: ${describe(del.error)}`);
    }
    return 1;
  }

  // ---------- 部品 ----------

  async function tursoTransport(): Promise<Transport> {
    const base = env.NEW_SITE_TURSO_API ?? TURSO_API;
    if (env.TURSO_API_TOKEN) return new FetchTransport(base, env.TURSO_API_TOKEN);
    const fromCli = await runCmd("turso", ["auth", "token"]);
    const token = fromCli.stdout.trim();
    if (fromCli.code === 0 && /^[\w-]+\.[\w-]+\.[\w-]+$/.test(token)) {
      io.log("  Turso の CLI のログインを使います");
      return new FetchTransport(base, token);
    }
    io.log("  Turso へのログインが必要です");
    if (!io.interactive) throw new Stop("Turso にログインしていません。turso auth login でログインするか、環境変数 TURSO_API_TOKEN を入れてから実行してください");
    const how = await io.choose("ログインのしかた", [
      { value: "login", label: "ブラウザでログインする(turso auth login)" },
      { value: "token", label: "API トークンを貼る(turso.tech → Settings → API Tokens で作る)" },
    ]);
    if (how === "token") return new FetchTransport(base, await io.secret("Turso の API トークン"));
    if ((await runCmd("turso", ["--version"])).code !== 0) {
      const install = process.platform === "darwin" ? "brew install tursodatabase/tap/turso" : "curl -sSfL https://get.tur.so/install.sh | bash";
      io.log(`  Turso の CLI が入っていません。入れるコマンド: ${install}${process.platform === "win32" ? "(Windows では WSL の中で)" : ""}`);
      if (process.platform === "win32" || !(await io.confirm("いま入れますか?", { default: true }))) throw new Stop("Turso の CLI を入れてから、もう一度実行してください(または API トークンを選んでください)");
      if ((await runInteractive("sh", ["-c", install])) !== 0) throw new Stop("Turso の CLI を入れられませんでした");
    }
    const headless = await io.confirm("この PC でブラウザを開けますか?(開けないときは、表示された URL を別の端末で開きます)", { default: true });
    if ((await runInteractive("turso", ["auth", "login", ...(headless ? [] : ["--headless"])])) !== 0) throw new Stop("Turso にログインできませんでした");
    const after = (await runCmd("turso", ["auth", "token"])).stdout.trim();
    if (!/^[\w-]+\.[\w-]+\.[\w-]+$/.test(after)) throw new Stop("Turso のログインを確かめられませんでした");
    return new FetchTransport(base, after);
  }

  async function vercelTransport(): Promise<Transport> {
    if (env.VERCEL_TOKEN) return new FetchTransport(env.NEW_SITE_VERCEL_API ?? VERCEL_API, env.VERCEL_TOKEN);
    const cli = new VercelCliTransport();
    if ((await cli.call("GET", "/v2/user")).ok) {
      io.log("  Vercel の CLI のログインを使います");
      return cli;
    }
    io.log("  Vercel へのログインが必要です");
    if (!io.interactive) throw new Stop(`Vercel にログインしていません。npx ${VERCEL_CLI.slice(1).join(" ")} login でログインするか、環境変数 VERCEL_TOKEN を入れてから実行してください`);
    if (!(await io.confirm("ブラウザで Vercel にログインしますか?(表示される URL を開いて承認します)", { default: true }))) throw new Stop("中止しました");
    if ((await runInteractive("npx", [...VERCEL_CLI, "login"])) !== 0 || !(await cli.call("GET", "/v2/user")).ok) throw new Stop("Vercel にログインできませんでした");
    return cli;
  }

  async function password(label: string): Promise<{ value: string; generated: boolean }> {
    if (!io.interactive) return { value: generatePassword(), generated: true };
    const how = await io.choose(label, [
      { value: "generate", label: "自動で作る(最後に 1 回だけ表示します)" },
      { value: "input", label: "自分で入れる" },
    ], { default: "generate" });
    if (how === "generate") return { value: generatePassword(), generated: true };
    for (;;) {
      const p = await io.secret(`${label}(12 文字以上)`);
      if (p.length < 12) {
        io.log("  12 文字以上にしてください");
        continue;
      }
      if ((await io.secret("もう一度")) === p) return { value: p, generated: false };
      io.log("  一致しません");
    }
  }

  async function askDomains(): Promise<string[]> {
    if (opts.noDomain) return [];
    let input = opts.domains;
    if (input === undefined) {
      if (!io.interactive || !(await io.confirm("カスタムドメイン(独自ドメイン)はありますか?", { default: false }))) return [];
      input = await io.ask("ドメイン(複数あればカンマ区切り。例: example.jp, www.example.jp)", { validate: (v) => (parseDomains(v).problems.length ? `使えない値: ${parseDomains(v).problems.join(", ")}` : parseDomains(v).domains.length ? null : "入力してください") });
    }
    const { domains, problems } = parseDomains(input);
    if (problems.length) throw new Stop(`ドメインの形がおかしいです: ${problems.join(", ")}`);
    return domains;
  }

  /** DNS がまだのドメインと、入れるレコードを表示する。まだのドメインを返す */
  async function dnsStatus(v: Vercel, projectId: string, list: string[]): Promise<string[]> {
    const notYet: string[] = [];
    for (const d of list) {
      const c = await v.domainConfig(projectId, d);
      if (c.ok && c.data.misconfigured === false) {
        io.log(`  ✓ ${d}: DNS は設定済みです`);
        continue;
      }
      const r = dnsRecordFor(d, c.ok ? c.data : null);
      io.log(`  ・${d}: ドメインの管理画面(お名前.com など)で DNS に次を入れてください → ${r.type} レコード ホスト名 ${r.name} 値 ${r.value}`);
      notYet.push(d);
    }
    return notYet;
  }

  async function ensureProductionBranch(v: Vercel, p: VercelProject, b: string) {
    const before = await v.project(p.id);
    const current = before.ok ? before.data.link?.productionBranch : undefined;
    if (current === b) return io.log(`  本番ブランチ: ${b}`);
    await v.setProductionBranch(p.id, b);
    const after = await v.project(p.id);
    if (after.ok && after.data.link?.productionBranch === b) return io.log(`  本番ブランチを ${b} にしました`);
    io.log(`  ! 本番ブランチを自動で ${b} にできませんでした(いまは ${current ?? "不明"})。`);
    io.log(`    今回のデプロイは ${b} で行います。今後 ${b} への変更で自動で作り直すには、Vercel → ${p.name} → Settings → Environments → Production の Branch Tracking を ${b} にしてください`);
  }

  async function verifySite(url: string, m: Mode): Promise<string> {
    const fetchSite = deps.fetchSite ?? defaultFetchSite;
    for (let i = 0; i < 3; i++) {
      try {
        const r = await fetchSite(url);
        if (r.status === 401 || r.status === 403) return `確認: ${url} は Vercel のログイン保護で開けませんでした(ブラウザで開いて確かめてください)`;
        if (r.status < 400 && r.text.includes(LOGIN_MARK[m])) return `確認: ログイン画面に「${LOGIN_MARK[m]}」と出ました(${m === "cms" ? "CMS モード" : "サロン版"})`;
        if (r.status < 400 && r.text.includes(LOGIN_MARK[m === "cms" ? "salon" : "cms"])) return `! 確認: ログイン画面のモードが違います。環境変数 APP_MODE を確かめてください`;
      } catch {
        // 公開直後は DNS・証明書の準備中のことがある。少し待ってやり直す
      }
      await sleep(pollMs);
    }
    return `! 確認: ${url} を開けませんでした。少し待ってからブラウザで開いてください`;
  }

  function deliverPasswords(siteUrl: string, p: { god: { value: string; generated: boolean }; admin: { value: string; generated: boolean } }) {
    const made = [p.god.generated && `オーナー(Godmode): ${p.god.value}`, p.admin.generated && `スタッフ: ${p.admin.value}`].filter(Boolean) as string[];
    if (!made.length) return io.log("  パスワードは、入れていただいたものを使います");
    if (opts.secretsOut) {
      const body = [`# ${siteUrl} のパスワード(安全な場所に移して、このファイルは消してください)`, `管理画面: ${siteUrl}/admin`, ...made, ""].join("\n");
      writeFileSync(opts.secretsOut, body, { mode: 0o600 });
      io.log(`  自動で作ったパスワードは ${opts.secretsOut} に書きました(画面には出していません)`);
      return;
    }
    if (!io.interactive) return io.log("  パスワードは自動で作りました。--secrets-out を付けずに動かしたため表示していません。Vercel の環境変数 GOD_PASSWORD・ADMIN_PASSWORD を変えて決め直してください");
    io.log("");
    io.log("  ▼ 自動で作ったパスワード(この画面にだけ出します。いま安全な場所に控えてください)");
    for (const m of made) io.log(`    ${m}`);
  }
}

export { run_ as runNewSite };
