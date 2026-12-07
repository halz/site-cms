// 新しいお店の立ち上げ(npm run new-site)の、純粋な部品。API・画面・ファイルには触れない(テストしやすくするため)
import { randomBytes, randomInt } from "node:crypto";

export type Mode = "cms" | "salon";

/** Vercel のプロジェクト名・Turso の DB 名に使える名前(英小文字・数字・ハイフン。先頭と末尾は英数字。2〜52 文字) */
export function projectNameProblem(name: string): string | null {
  if (!name) return "名前を入れてください";
  if (name.length < 2 || name.length > 52) return "2〜52 文字にしてください";
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(name)) return "英小文字・数字・ハイフンだけにしてください(先頭と末尾は英数字、ハイフンは続けない)";
  return null;
}

/** 表示名からプロジェクト名の候補を作る(英数字が無ければ空) */
export function suggestProjectName(display: string): string {
  return display
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 52)
    .replace(/-+$/g, "");
}

/** ドメインの入力(カンマ・空白区切り)を、小文字・重複なしの一覧にする。おかしな値は problems に */
export function parseDomains(input: string): { domains: string[]; problems: string[] } {
  const domains: string[] = [];
  const problems: string[] = [];
  for (const raw of input.split(/[\s,、]+/)) {
    const d = raw
      .trim()
      .toLowerCase()
      .replace(/^https?:\/\//, "")
      .replace(/\/.*$/, "")
      .replace(/\.$/, "");
    if (!d) continue;
    if (!/^(?=.{4,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(d) || d.endsWith(".vercel.app")) problems.push(raw.trim());
    else if (!domains.includes(d)) domains.push(d);
  }
  return { domains, problems };
}

/** www.example.jp と example.jp の両方があれば、www は example.jp へ転送する(どちらで開いても同じ URL になる) */
export function domainRedirects(domains: string[]): Map<string, string> {
  const map = new Map<string, string>();
  for (const d of domains) if (d.startsWith("www.") && domains.includes(d.slice(4))) map.set(d, d.slice(4));
  return map;
}

/** 推測されにくい文字列(英数字だけ。紛らわしい文字 0O1lI は使わない) */
export function generatePassword(length = 20): string {
  const chars = "ABCDEFGHJKMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
  let s = "";
  for (let i = 0; i < length; i++) s += chars[randomInt(chars.length)];
  return s;
}

export const generateSecret = () => randomBytes(32).toString("base64");

export type SiteSecrets = { godPassword: string; adminPassword: string; sessionSecret: string; cronSecret: string };
export type VercelEnvVar = { key: string; value: string; type: "plain" | "encrypted"; target: ["production"] };

/** Vercel に入れる環境変数(Production だけ。プレビューのデプロイが本番の DB に触れないように) */
export function siteEnv(o: { mode: Mode; dbUrl: string; dbToken: string; secrets: SiteSecrets }): VercelEnvVar[] {
  const e = (key: string, value: string, type: VercelEnvVar["type"] = "encrypted"): VercelEnvVar => ({ key, value, type, target: ["production"] });
  return [
    ...(o.mode === "cms" ? [e("APP_MODE", "cms", "plain")] : []),
    e("TURSO_DATABASE_URL", o.dbUrl, "plain"),
    e("TURSO_AUTH_TOKEN", o.dbToken),
    e("SESSION_SECRET", o.secrets.sessionSecret),
    e("GOD_PASSWORD", o.secrets.godPassword),
    e("ADMIN_PASSWORD", o.secrets.adminPassword),
    e("CRON_SECRET", o.secrets.cronSecret),
  ];
}

/** 登録したドメイン(example.jp・example.co.jp)。サブドメイン(www.example.jp)なら、その元のドメイン */
export function apexOf(domain: string): string {
  const labels = domain.split(".");
  const n = /\.(co|or|ne|ac|go|ed|gr|lg|ad)\.jp$|\.(co|org|ac|gov)\.uk$|\.com\.au$/.test(domain) ? 3 : 2;
  return labels.slice(-n).join(".");
}
export const isApex = (domain: string) => apexOf(domain) === domain;

export type DnsRecord = { type: "A" | "CNAME"; name: string; value: string };
type DomainConfig = { recommendedIPv4?: { rank: number; value: string[] }[]; recommendedCNAME?: { rank: number; value: string }[] } | null;
const best = <T extends { rank: number }>(list: T[] | undefined) => [...(list ?? [])].sort((a, b) => a.rank - b.rank)[0];

/** ドメインに入れる DNS のレコード。Vercel の推奨値があればそれを、無ければ Vercel の既定値を使う */
export function dnsRecordFor(domain: string, config: DomainConfig): DnsRecord {
  if (isApex(domain)) return { type: "A", name: "@", value: best(config?.recommendedIPv4)?.value[0] ?? "76.76.21.21" };
  const apex = apexOf(domain);
  return { type: "CNAME", name: domain.slice(0, -(apex.length + 1)), value: best(config?.recommendedCNAME)?.value ?? "cname.vercel-dns.com." };
}

/** GitHub のリモート URL から owner/repo を取り出す(https・ssh・プロキシ経由の URL) */
export function repoFromRemote(url: string): string | null {
  const m = url.trim().match(/[/:]([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+?)(?:\.git)?\/?$/);
  return m ? `${m[1]}/${m[2]}` : null;
}

/** ログに出してよい形にする(長い値は先頭だけ) */
export const mask = (value: string) => (value.length <= 4 ? "****" : `${value.slice(0, 2)}${"*".repeat(Math.min(12, value.length - 2))}`);

/** CMS モード・サロン版それぞれのログイン画面に出る文言(デプロイ後の確認に使う。src/app/admin/login/page.tsx) */
export const LOGIN_MARK: Record<Mode, string> = { cms: "サイトの管理にログイン", salon: "サロン管理にログイン" };
