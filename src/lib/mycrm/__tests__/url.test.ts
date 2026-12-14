import { describe, expect, it } from "vitest";
import { checkMycrmUrl, isPrivateAddress } from "../url";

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

  it("手元の別名(*.localhost・*.test)は、allowLocal のときだけ http で通る。本番では通らない", () => {
    expect(checkMycrmUrl("http://crm.shop.localhost:3000", dev)).toEqual({ ok: true, origin: "http://crm.shop.localhost:3000" });
    expect(checkMycrmUrl("http://crm.shop.test:3000", dev)).toEqual({ ok: true, origin: "http://crm.shop.test:3000" });
    expect(checkMycrmUrl("http://crm.shop.test:3000", prod).ok).toBe(false);
    expect(checkMycrmUrl("http://crm.shop.localhost:3000", prod).ok).toBe(false);
    expect(checkMycrmUrl("https://crm.shop.localhost", prod).ok).toBe(false);
    expect(checkMycrmUrl("http://crm.shop.testing:3000", dev).ok).toBe(false);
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
