import { afterEach, describe, expect, it, vi } from "vitest";
import { appMode, cmsAllows, isCmsMode, parseAppMode } from "../app-mode";

describe("アプリのモード", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("APP_MODE=cms のときだけ CMS モード。ほかはサロン", () => {
    vi.stubEnv("APP_MODE", "");
    expect(appMode()).toBe("salon");
    vi.stubEnv("APP_MODE", "salon");
    expect(isCmsMode()).toBe(false);
    vi.stubEnv("APP_MODE", "cms");
    expect(appMode()).toBe("cms");
    expect(isCmsMode()).toBe(true);
  });

  it("前後の空白・引用符・大文字は無視する", () => {
    for (const v of [" cms", "cms ", "CMS", "Cms", '"cms"', "'cms'", " \"cms\" ", "cms\n"]) expect(parseAppMode(v), JSON.stringify(v)).toBe("cms");
    for (const v of [undefined, "", "cmss", "c ms", "salon", '"cms', "true"]) expect(parseAppMode(v), JSON.stringify(v)).toBe("salon");
  });
});

describe("CMS モードで開ける画面", () => {
  it.each(["/admin/lp", "/admin/lp/3", "/admin/lp/new", "/admin/lp-editor/3", "/admin/lp-preview/3", "/site-assets/abc", "/site-assets/ig/1", "/admin/settings", "/admin/settings/ai", "/admin/settings/instagram", "/admin/settings/google", "/admin/settings/permissions", "/admin/marketing", "/admin/marketing/reviews", "/admin/audit", "/admin/login", "/api/social/google/connect", "/api/cron/daily", "/api/favicon", "/api/export/audit", "/api/version"])(
    "開ける: %s",
    (path) => expect(cmsAllows(path)).toBe(true),
  );

  it.each(["/admin", "/admin/reservations", "/admin/customers/1", "/admin/checkout", "/admin/reception", "/admin/messages", "/admin/inventory", "/admin/sales", "/admin/reports", "/admin/promotions", "/admin/settings/menus", "/admin/settings/staff", "/admin/settings/booking", "/admin/settings/line", "/admin/settings/sms", "/admin/settings/checkin", "/admin/settings/consent", "/admin/settings/social", "/book", "/book/form", "/api/book/slots", "/api/auth/line/callback", "/api/sms/webhook/x", "/api/export/sales", "/admin/receipt/1", "/lpx", "/sitex"])(
    "開けない: %s",
    (path) => expect(cmsAllows(path)).toBe(false),
  );
});
