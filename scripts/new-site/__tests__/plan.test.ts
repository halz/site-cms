import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { apexOf, dnsRecordFor, domainRedirects, generatePassword, LOGIN_MARK, parseDomains, projectNameProblem, repoFromRemote, siteEnv, suggestProjectName } from "../plan";
import { tokyoLocation } from "../turso";

describe("プロジェクト名", () => {
  it.each(["shop-example", "ab", "a1-b2-c3"])("使える: %s", (n) => expect(projectNameProblem(n)).toBeNull());
  it.each(["", "a", "Shop", "shop_example", "-shop", "shop-", "shop--x", "お店", "a".repeat(53)])("使えない: %s", (n) => expect(projectNameProblem(n)).not.toBeNull());
  it("表示名から候補を作る", () => {
    expect(suggestProjectName("Hair Salon ABC")).toBe("hair-salon-abc");
    expect(suggestProjectName("ＡＢＣ カフェ")).toBe("abc");
    expect(suggestProjectName("お店")).toBe("");
  });
});

describe("ドメイン", () => {
  it("カンマ・空白・URL の形を受け付け、小文字・重複なしにする", () => {
    expect(parseDomains("Example.jp, www.example.jp　https://shop.example.co.jp/ example.jp")).toEqual({ domains: ["example.jp", "www.example.jp", "shop.example.co.jp"], problems: [] });
  });
  it("おかしな値を返す", () => {
    expect(parseDomains("example, foo.vercel.app, a_b.jp").problems).toEqual(["example", "foo.vercel.app", "a_b.jp"]);
  });
  it("www と元のドメインの両方があれば www を転送する", () => {
    expect([...domainRedirects(["example.jp", "www.example.jp", "www.other.jp"])]).toEqual([["www.example.jp", "example.jp"]]);
  });
  it("登録したドメインと DNS のレコード", () => {
    expect(apexOf("www.example.co.jp")).toBe("example.co.jp");
    expect(dnsRecordFor("example.jp", null)).toEqual({ type: "A", name: "@", value: "76.76.21.21" });
    expect(dnsRecordFor("example.jp", { recommendedIPv4: [{ rank: 2, value: ["1.1.1.1"] }, { rank: 1, value: ["2.2.2.2"] }] }).value).toBe("2.2.2.2");
    expect(dnsRecordFor("www.example.jp", { recommendedCNAME: [{ rank: 1, value: "x.vercel-dns-017.com." }] })).toEqual({ type: "CNAME", name: "www", value: "x.vercel-dns-017.com." });
    expect(dnsRecordFor("shop.example.co.jp", null)).toEqual({ type: "CNAME", name: "shop", value: "cname.vercel-dns.com." });
    expect(dnsRecordFor("example.co.jp", null).type).toBe("A");
  });
});

describe("環境変数とパスワード", () => {
  const secrets = { godPassword: "g".repeat(20), adminPassword: "a".repeat(20), sessionSecret: "s", cronSecret: "c" };
  it("必要なものがそろい、すべて Production だけ・秘密は暗号化。APP_MODE は入れない(廃止済み)", () => {
    const env = siteEnv({ dbUrl: "libsql://x", dbToken: "t", secrets });
    expect(env.map((e) => e.key)).toEqual(["TURSO_DATABASE_URL", "TURSO_AUTH_TOKEN", "SESSION_SECRET", "GOD_PASSWORD", "ADMIN_PASSWORD", "CRON_SECRET"]);
    expect(env.every((e) => e.target.length === 1 && e.target[0] === "production")).toBe(true);
    expect(env.filter((e) => e.type === "plain").map((e) => e.key)).toEqual(["TURSO_DATABASE_URL"]);
  });
  it("パスワードは 20 文字・紛らわしい文字なし・毎回ちがう", () => {
    const a = generatePassword();
    expect(a).toMatch(/^[A-HJ-NP-Za-km-z2-9]{20}$/);
    expect(generatePassword()).not.toBe(a);
  });
});

describe("そのほか", () => {
  it("リモートの URL からリポジトリ", () => {
    expect(repoFromRemote("https://github.com/halz/Reta-Hairsalon.git")).toBe("halz/Reta-Hairsalon");
    expect(repoFromRemote("git@github.com:halz/Reta-Hairsalon.git")).toBe("halz/Reta-Hairsalon");
    expect(repoFromRemote("http://local_proxy@127.0.0.1:1234/git/halz/Reta-Hairsalon")).toBe("halz/Reta-Hairsalon");
  });
  it("東京の場所", () => {
    expect(tokyoLocation({ "aws-us-east-1": "US East", "aws-ap-northeast-1": "Tokyo" })).toBe("aws-ap-northeast-1");
    expect(tokyoLocation({ ams: "Amsterdam", nrt: "Tokyo, Japan" })).toBe("nrt");
    expect(tokyoLocation({ ams: "Amsterdam" })).toBeNull();
  });
});

describe("デプロイ後の確認の文言", () => {
  it("ログイン画面の実際の文言と一致している(画面を変えたら、ここも直す)", () => {
    const page = readFileSync(new URL("../../../src/app/admin/login/page.tsx", import.meta.url), "utf8");
    expect(page).toContain(LOGIN_MARK);
  });
});
