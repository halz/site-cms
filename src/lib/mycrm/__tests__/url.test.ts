import { describe, expect, it } from "vitest";
import { checkMycrmUrl, exactOrigin, isPrivateAddress } from "../url";

const prod = { allowLocal: false };
const dev = { allowLocal: true };

describe("checkMycrmUrl: origin だけ・https だけ", () => {
  it("https の origin を受ける(末尾の / は取る)", () => {
    expect(checkMycrmUrl("https://crm.example.com", prod)).toEqual({ ok: true, origin: "https://crm.example.com" });
    expect(checkMycrmUrl(" https://crm.example.com/ ", prod)).toEqual({ ok: true, origin: "https://crm.example.com" });
    expect(checkMycrmUrl("https://crm.example.com:8443", prod)).toEqual({ ok: true, origin: "https://crm.example.com:8443" });
  });

  it("経路・クエリ・ハッシュ・ユーザー情報は断る", () => {
    for (const u of ["https://crm.example.com/app", "https://crm.example.com/?a=1", "https://crm.example.com/#x", "https://u:p@crm.example.com", "https://u@crm.example.com"]) {
      expect(checkMycrmUrl(u, prod).ok, u).toBe(false);
    }
  });

  it("https 以外は断る(http・ftp・javascript・空・壊れた形)", () => {
    for (const u of ["http://crm.example.com", "ftp://crm.example.com", "javascript:alert(1)", "", "   ", "crm.example.com", "https://"]) {
      expect(checkMycrmUrl(u, prod).ok, u).toBe(false);
      expect(checkMycrmUrl(u, dev).ok, u).toBe(false);
    }
  });

  it("http は、手元の確認用(allowLocal)の localhost・127.0.0.1 だけ", () => {
    expect(checkMycrmUrl("http://localhost:3000", dev)).toEqual({ ok: true, origin: "http://localhost:3000" });
    expect(checkMycrmUrl("http://127.0.0.1:3100", dev)).toEqual({ ok: true, origin: "http://127.0.0.1:3100" });
    expect(checkMycrmUrl("http://crm.example.com", dev).ok).toBe(false);
    expect(checkMycrmUrl("http://192.168.0.5", dev).ok).toBe(false);
    expect(checkMycrmUrl("http://localhost:3000", prod).ok).toBe(false);
  });

  it("手元の別名(*.localhost・*.test)は、allowLocal でも http では通らない(製品の判定には、別名の例外が無い)", () => {
    for (const u of ["http://crm.shop.localhost:3000", "http://crm.shop.test:3000", "http://site.localhost"]) {
      expect(checkMycrmUrl(u, dev).ok, u).toBe(false);
      expect(checkMycrmUrl(u, prod).ok, u).toBe(false);
    }
    expect(checkMycrmUrl("https://crm.shop.localhost", prod).ok).toBe(false);
  });

  it("本番では localhost・内側の IP・IPv6・社内の名前を断る", () => {
    for (const u of [
      "https://localhost",
      "https://127.0.0.1",
      "https://10.0.0.1",
      "https://192.168.1.1",
      "https://172.16.0.1",
      "https://169.254.169.254",
      "https://100.64.0.1",
      "https://0.0.0.0",
      "https://[::1]",
      "https://[fe80::1]",
      "https://foo.localhost",
      "https://printer.local",
      "https://db.internal",
      "https://intranet",
      "https://127.1",
      "https://2130706433",
    ]) {
      expect(checkMycrmUrl(u, prod).ok, u).toBe(false);
    }
    expect(checkMycrmUrl("https://8.8.8.8", prod).ok).toBe(true);
  });
});

describe("isPrivateAddress(DNS の結果)", () => {
  it("内側の IPv4・IPv6 は true、公開の IP は false", () => {
    for (const a of ["127.0.0.1", "10.1.2.3", "192.168.0.1", "172.31.0.1", "169.254.1.1", "100.100.0.1", "0.0.0.0", "::1", "fe80::1", "fc00::1", "::ffff:127.0.0.1", "::ffff:10.0.0.1"]) {
      expect(isPrivateAddress(a), a).toBe(true);
    }
    for (const a of ["8.8.8.8", "1.1.1.1", "93.184.216.34", "2606:4700:4700::1111", "::ffff:8.8.8.8"]) {
      expect(isPrivateAddress(a), a).toBe(false);
    }
  });
});

describe("保存するときの、ホスト名に使えない文字の確認", () => {
  const bad = [
    "https://*.example.com",
    "https://*",
    "https://crm.example.com;x",
    "https://crm.example.com,https://evil.example",
    "https://crm.example.com https://evil.example",
    "https://crm.example.com\thttps://evil.example",
    "https://crm.example.com\nhttps://evil.example",
    "https://crm.exa'mple.com",
    'https://crm.exa"mple.com',
    "https://crm.exam|ple.com",
    "https://crm.exam<ple.com",
    "https://crm_example.com",
    "https://-crm.example.com",
    "https://crm.example.com-",
    "https://crm..example.com",
    "https://crm.example.com\\x",
  ];
  it("ワイルドカード・空白・記号・区切りが入ったものは、本番でも手元でも断る", () => {
    for (const u of bad) {
      expect(checkMycrmUrl(u, prod).ok, u).toBe(false);
      expect(checkMycrmUrl(u, dev).ok, u).toBe(false);
    }
  });
  it("正しい形(ポート付き・サブドメイン・ハイフン・数字)は、これまでどおり通る", () => {
    for (const u of ["https://crm.example.com", "https://crm.example.com:8443", "https://my-crm.sub.example.co.jp", "https://crm2.example.com:3100", "https://xn--eckwd4c7c.example.com"]) {
      expect(checkMycrmUrl(u, prod), u).toEqual({ ok: true, origin: u });
    }
    expect(checkMycrmUrl("http://localhost:3000", dev).ok).toBe(true);
    expect(checkMycrmUrl("http://127.0.0.1:3100", dev).ok).toBe(true);
  });
});

describe("exactOrigin: ヘッダーに入れる直前の「ちょうど 1 つの origin」の確認", () => {
  it("正しい origin(ポート付きを含む)はそのまま返す", () => {
    for (const u of ["https://crm.example.com", "https://crm.example.com:8443", "http://localhost:3000", "http://127.0.0.1:3100", "https://a-b.c.example.org"]) {
      expect(exactOrigin(u), u).toBe(u);
    }
  });
  it("複数の origin・ワイルドカード・区切り・パス・ユーザー情報・制御文字などは、すべて null", () => {
    const cases: unknown[] = [
      "https://a.example.com https://b.example.com",
      " https://a.example.com",
      "https://a.example.com ",
      "https://a.example.com,https://b.example.com",
      "https://a.example.com;script-src *",
      "https://a.example.com; frame-ancestors *",
      "https://*.example.com",
      "https://*",
      "*",
      "https:",
      "https://a.example.com/",
      "https://a.example.com/path",
      "https://a.example.com?x=1",
      "https://a.example.com#x",
      "https://user@a.example.com",
      "https://u:p@a.example.com",
      "https://a.example.com\r\nX-Evil: 1",
      "https://a.example.com\u0000",
      "https://a.example.com'",
      'https://a.example.com"',
      "https://A.EXAMPLE.com",
      "https://a.example.com:443",
      "ftp://a.example.com",
      "javascript:alert(1)",
      "'self'",
      "https://[::1]",
      "",
      null,
      undefined,
      123,
    ];
    for (const c of cases) expect(exactOrigin(c), String(c)).toBeNull();
  });
});
