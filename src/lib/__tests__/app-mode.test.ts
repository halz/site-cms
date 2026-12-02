import { afterEach, describe, expect, it, vi } from "vitest";
import { appMode, cmsAllows, isCmsMode } from "../app-mode";

describe("アプリのモード", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("APP_MODE=cms のときだけ CMS モード。ほかはサロン", () => {
    vi.stubEnv("APP_MODE", "");
    expect(appMode()).toBe("salon");
    vi.stubEnv("APP_MODE", "CMS");
    expect(isCmsMode()).toBe(false);
    vi.stubEnv("APP_MODE", "cms");
    expect(appMode()).toBe("cms");
    expect(isCmsMode()).toBe(true);
  });
});

describe("CMS モードで開ける画面", () => {
  it.each(["/lp", "/lp/3", "/lp/new", "/lp-editor/3", "/lp-preview/3", "/site", "/site/spring", "/site-assets/abc", "/site-assets/ig/1", "/settings", "/settings/ai", "/settings/instagram", "/settings/google", "/settings/permissions", "/marketing", "/marketing/reviews", "/audit", "/login", "/api/social/google/connect", "/api/cron/daily", "/api/favicon", "/api/export/audit", "/api/version"])(
    "開ける: %s",
    (path) => expect(cmsAllows(path)).toBe(true),
  );

  it.each(["/", "/reservations", "/customers/1", "/checkout", "/reception", "/messages", "/inventory", "/sales", "/reports", "/promotions", "/settings/menus", "/settings/staff", "/settings/booking", "/settings/line", "/settings/sms", "/settings/checkin", "/settings/consent", "/settings/social", "/book", "/book/form", "/api/book/slots", "/api/auth/line/callback", "/api/sms/webhook/x", "/api/export/sales", "/receipt/1", "/lpx", "/sitex"])(
    "開けない: %s",
    (path) => expect(cmsAllows(path)).toBe(false),
  );
});
