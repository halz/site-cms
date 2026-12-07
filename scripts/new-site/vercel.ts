// Vercel の REST API(https://vercel.com/docs/rest-api)。プロジェクト・環境変数・ドメイン・デプロイ
import type { Transport } from "./api";
import type { VercelEnvVar } from "./plan";

export type VercelTeam = { id: string; slug: string; name?: string };
export type VercelProject = { id: string; name: string; link?: { productionBranch?: string; type?: string; repo?: string; org?: string } };
export type VercelDomain = { name: string; verified: boolean; redirect?: string | null; verification?: { type: string; domain: string; value: string; reason: string }[] };
export type DomainConfig = { misconfigured?: boolean; recommendedIPv4?: { rank: number; value: string[] }[]; recommendedCNAME?: { rank: number; value: string }[] };
export type Deployment = { id: string; url?: string; readyState?: string; inspectorUrl?: string; alias?: string[]; errorMessage?: string };

const enc = encodeURIComponent;

export class Vercel {
  constructor(
    private t: Transport,
    private teamId: string | null = null,
  ) {}

  setTeam(teamId: string | null) {
    this.teamId = teamId;
  }
  private q(path: string, extra: Record<string, string> = {}) {
    const params = new URLSearchParams({ ...(this.teamId ? { teamId: this.teamId } : {}), ...extra }).toString();
    return params ? `${path}${path.includes("?") ? "&" : "?"}${params}` : path;
  }

  user() {
    return this.t.call<{ user: { username: string; defaultTeamId?: string | null } }>("GET", "/v2/user");
  }
  teams() {
    return this.t.call<{ teams: VercelTeam[] }>("GET", "/v2/teams");
  }
  project(name: string) {
    return this.t.call<VercelProject>("GET", this.q(`/v9/projects/${enc(name)}`));
  }
  createProject(o: { name: string; repo: string; env: VercelEnvVar[] }) {
    return this.t.call<VercelProject>("POST", this.q("/v11/projects"), {
      name: o.name,
      framework: "nextjs",
      gitRepository: { type: "github", repo: o.repo },
      environmentVariables: o.env,
    });
  }
  /** 本番ブランチを変える。うまくいったかは project().link.productionBranch で確かめる */
  setProductionBranch(projectId: string, branch: string) {
    return this.t.call<unknown>("PATCH", this.q(`/v9/projects/${enc(projectId)}/branch`), { branch });
  }
  addDomain(projectId: string, name: string, redirect?: string) {
    return this.t.call<VercelDomain>("POST", this.q(`/v10/projects/${enc(projectId)}/domains`), { name, ...(redirect ? { redirect, redirectStatusCode: 308 } : {}) });
  }
  domains(projectId: string) {
    return this.t.call<{ domains: VercelDomain[] }>("GET", this.q(`/v9/projects/${enc(projectId)}/domains`));
  }
  verifyDomain(projectId: string, name: string) {
    return this.t.call<VercelDomain>("POST", this.q(`/v9/projects/${enc(projectId)}/domains/${enc(name)}/verify`));
  }
  domainConfig(projectId: string, name: string) {
    return this.t.call<DomainConfig>("GET", this.q(`/v6/domains/${enc(name)}/config`, { projectIdOrName: projectId }));
  }
  deploy(o: { project: VercelProject; org: string; repo: string; ref: string }) {
    return this.t.call<Deployment>("POST", this.q("/v13/deployments"), {
      name: o.project.name,
      project: o.project.id,
      target: "production",
      gitSource: { type: "github", org: o.org, repo: o.repo, ref: o.ref },
    });
  }
  deployment(id: string) {
    return this.t.call<Deployment>("GET", this.q(`/v13/deployments/${enc(id)}`));
  }
}
