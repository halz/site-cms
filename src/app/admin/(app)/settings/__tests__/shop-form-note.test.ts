// 電話番号の入力用の説明は、MyCRM から引き継いだ(文字で出す)ときは出さない。自分で打つときは出す
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { DEFAULT_SETTINGS } from "@/lib/settings";
import { SettingsForm } from "../settings-form";

vi.mock("server-only", () => ({}));
vi.mock("../actions", () => ({ saveShopSettings: async () => null }));

const html = (phone: boolean) =>
  renderToStaticMarkup(
    createElement(SettingsForm, {
      settings: DEFAULT_SETTINGS,
      inherit: { from: { name: false, phone, address: false, hours: false }, values: DEFAULT_SETTINGS, mycrmUrl: null },
    }),
  );

describe("電話番号の説明", () => {
  it("引き継いだとき: 説明は出ない。自分で打つとき: 出て、入力欄が指す", () => {
    expect(html(true)).not.toContain("shopPhoneNote");
    const h = html(false);
    expect(h).toContain('id="shopPhoneNote"');
    expect(h).toContain('aria-describedby="shopPhoneNote"');
  });
});
