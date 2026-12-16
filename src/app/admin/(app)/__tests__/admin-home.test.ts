import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";

// redirect は例外で止まる(Next.js と同じ)。行き先だけを取り出す
class Redirect extends Error {
  constructor(readonly to: string) {
    super(`redirect:${to}`);
  }
}
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Redirect(to);
  },
}));
const access = vi.fn();
const denied = vi.fn();
vi.mock("@/lib/mycrm/embed-view", () => ({ deniedHref: (key: string, fb: string) => denied(key, fb) }));
vi.mock("@/lp/public", () => ({ lpAccess: () => access() }));

import AdminHome from "../page";

async function homeFor(a: { view: boolean }, sp: Record<string, string> = {}): Promise<string> {
  access.mockResolvedValue({ enabled: true, edit: a.view, publish: false, view: a.view });
  try {
    await AdminHome({ searchParams: Promise.resolve(sp) } as never);
  } catch (e) {
    if (e instanceof Redirect) return e.to;
    throw e;
  }
  throw new Error("redirect されなかった");
}

describe("/admin の行き先", () => {
  beforeEach(() => {
    access.mockReset();
    denied.mockReset();
  });

  it("LP を開ける人(編集か公開の権限がある人・オーナー)は LP 作成へ", async () => {
    expect(await homeFor({ view: true })).toBe("/admin/lp");
  });

  it("?denied=lp で権限が無いときは、案内の行き先(deniedHref)へ。見られる人は今まで通り LP 作成へ", async () => {
    denied.mockImplementation((key: string) => `/admin/embed-denied?to=${key}`);
    expect(await homeFor({ view: false }, { denied: "lp" })).toBe("/admin/embed-denied?to=lp");
    expect(await homeFor({ view: true }, { denied: "lp" })).toBe("/admin/lp");
  });

  it("権限の無いスタッフは設定へ(/admin/lp へ送ると /admin へ戻されて、繰り返しになる)", async () => {
    expect(await homeFor({ view: false })).toBe("/admin/settings");
  });

  it("行き先の画面は、権限が無い人を /admin へ戻さない(戻すと /admin と行き来して止まらなくなる)", () => {
    const settings = readFileSync(new URL("../settings/page.tsx", import.meta.url), "utf8");
    expect(settings).not.toMatch(/redirect\(/);
    expect(settings).not.toMatch(/requireLpView|lpAccess\(\).*redirect/);
  });
});
