// 設定の入力欄(URL・キー)が、ほかの設定の欄と同じく、タッチ端末で高さ 44px 以上(touch:min-h-11)になること
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("../actions", () => ({ saveMycrm: vi.fn(), testMycrm: vi.fn(), importNow: vi.fn(), disconnectMycrm: vi.fn() }));

describe("MyCRM 連携の設定フォーム", () => {
  it("URL の欄とキーの欄が、touch:min-h-11 を持つ(ボタンは今までどおり h-11)", async () => {
    const { MycrmForm } = await import("../mycrm-forms");
    const html = renderToStaticMarkup(createElement(MycrmForm, { initial: { enabled: true, url: "https://crm.example.com", keyLast4: "abcd", connected: true } }));
    const inputs = [...html.matchAll(/<input\b[^>]*>/g)].map((m) => m[0]);
    for (const id of ["mycrm-url", "mycrm-key"]) {
      const tag = inputs.find((t) => t.includes(`id="${id}"`));
      expect(tag, id).toBeTruthy();
      expect(tag, id).toContain("touch:min-h-11");
    }
    expect(html).toContain("h-11!");
  });
});
