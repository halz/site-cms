import { describe, expect, it } from "vitest";
import { API_SWITCH_KEYS, apiSwitchFor, DEFAULT_API_SWITCHES, normalizeApiSwitches } from "../api-switches";

describe("API のオン・オフ", () => {
  it("既定はすべてオフ", () => {
    expect(API_SWITCH_KEYS.every((k) => DEFAULT_API_SWITCHES[k] === false)).toBe(true);
    expect(normalizeApiSwitches(undefined)).toEqual(DEFAULT_API_SWITCHES);
  });

  it("true のものだけオン。知らないキー・true 以外は無視", () => {
    const s = normalizeApiSwitches({ sms: true, line: "yes", unknown: true });
    expect(s.sms).toBe(true);
    expect(s.line).toBe(false);
    expect(Object.keys(s)).toEqual([...API_SWITCH_KEYS]);
  });

  it.each([
    ["/api/auth/line/callback", "line"],
    ["/api/book/photos/3", "book"],
    ["/api/checkin/latest", "checkin"],
    ["/api/export/sales", "export"],
    ["/api/export/customers", "export"],
    ["/api/purchases/1/photo", "purchases"],
    ["/api/sms/webhook/abc", "sms"],
  ])("%s → %s", (path, key) => {
    expect(apiSwitchFor(path)).toBe(key);
  });

  it.each(["/api/social/google/connect", "/api/cron/daily", "/api/favicon", "/api/version", "/api/export/audit", "/api/bookx", "/admin/lp"])(
    "%s は切り替えの対象外(いつも使える)",
    (path) => {
      expect(apiSwitchFor(path)).toBeNull();
    },
  );
});
