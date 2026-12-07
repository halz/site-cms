// Turso の Platform API(https://docs.turso.tech/api-reference)。DB の作成と、アプリが使うトークンの発行
import type { ApiResult, Transport } from "./api";

export type TursoOrg = { name: string; slug: string; type?: string };
export type TursoGroup = { name: string; primary?: string; locations?: string[] };
export type TursoDb = { Name: string; Hostname: string; DbId?: string };

const enc = encodeURIComponent;

export class Turso {
  constructor(private t: Transport) {}

  orgs() {
    return this.t.call<TursoOrg[]>("GET", "/v1/organizations");
  }
  groups(org: string) {
    return this.t.call<{ groups: TursoGroup[] }>("GET", `/v1/organizations/${enc(org)}/groups`);
  }
  locations() {
    return this.t.call<{ locations: Record<string, string> }>("GET", "/v1/locations");
  }
  createGroup(org: string, name: string, location: string) {
    return this.t.call<{ group: TursoGroup }>("POST", `/v1/organizations/${enc(org)}/groups`, { name, location });
  }
  createDb(org: string, name: string, group: string) {
    return this.t.call<{ database: TursoDb }>("POST", `/v1/organizations/${enc(org)}/databases`, { name, group });
  }
  getDb(org: string, name: string) {
    return this.t.call<{ database: TursoDb }>("GET", `/v1/organizations/${enc(org)}/databases/${enc(name)}`);
  }
  deleteDb(org: string, name: string) {
    return this.t.call<unknown>("DELETE", `/v1/organizations/${enc(org)}/databases/${enc(name)}`);
  }
  /** アプリ用のトークン(読み書き・無期限)。値は呼び出し側で Vercel の環境変数にだけ渡す */
  createDbToken(org: string, name: string): Promise<ApiResult<{ jwt: string }>> {
    return this.t.call<{ jwt: string }>("POST", `/v1/organizations/${enc(org)}/databases/${enc(name)}/auth/tokens?expiration=never&authorization=full-access`);
  }
}

/** 東京の場所のコード(組織によって aws-ap-northeast-1 か nrt) */
export function tokyoLocation(locations: Record<string, string>): string | null {
  const codes = Object.keys(locations);
  return codes.find((c) => c === "aws-ap-northeast-1") ?? codes.find((c) => c === "nrt") ?? codes.find((c) => /tokyo/i.test(locations[c])) ?? null;
}
