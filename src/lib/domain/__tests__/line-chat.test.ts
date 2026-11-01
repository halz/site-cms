import { describe, expect, it } from "vitest";
import { bookingPingText, chatManagerUrl, customerTalkUrl, isAllowedChatUrl, isLiffId, liffUrl, shouldPushRequest } from "../line-chat";

describe("line-chat", () => {
  it("チャット画面の URL は LINE の管理画面ドメインだけ許可", () => {
    expect(isAllowedChatUrl("https://chat.line.biz/U123/chat")).toBe(true);
    expect(isAllowedChatUrl("https://manager.line.biz/account/@abc/chat")).toBe(true);
    expect(isAllowedChatUrl("http://chat.line.biz/")).toBe(false);
    expect(isAllowedChatUrl("https://evil.example/chat.line.biz")).toBe(false);
    expect(isAllowedChatUrl("not a url")).toBe(false);
  });
  it("上書き > ベーシック ID > トップ の順で URL を決める", () => {
    expect(chatManagerUrl({ override: "https://chat.line.biz/U1", basicId: "@abc" })).toBe("https://chat.line.biz/U1");
    expect(chatManagerUrl({ override: "https://evil.example/", basicId: "@abc" })).toBe("https://manager.line.biz/account/%40abc/chat");
    expect(chatManagerUrl({})).toBe("https://chat.line.biz/");
  });
  it("お客様側のトーク URL は本文をパーセントエンコードする", () => {
    expect(customerTalkUrl("@abc", "予約番号 12")).toBe("https://line.me/R/oaMessage/%40abc/?%E4%BA%88%E7%B4%84%E7%95%AA%E5%8F%B7%2012");
    expect(customerTalkUrl("abc")).toBe("https://line.me/R/ti/p/%40abc");
    expect(bookingPingText(12)).toContain("予約番号 12");
  });

  it("LIFF の URL と ID の形式", () => {
    expect(liffUrl("1234567890-AbCdEfGh")).toBe("https://liff.line.me/1234567890-AbCdEfGh");
    expect(isLiffId("1234567890-AbCdEfGh")).toBe(true);
    expect(isLiffId("abc")).toBe(false);
    expect(isLiffId("1234567890-")).toBe(false);
  });
  it("受付の Push は、設定オン・トークンあり・LINE 連携済み・LINE 外からの予約のときだけ", () => {
    const base = { requestNotice: true, hasToken: true, lineLinked: true, viaLiff: false };
    expect(shouldPushRequest(base)).toBe(true);
    expect(shouldPushRequest({ ...base, viaLiff: true })).toBe(false);
    expect(shouldPushRequest({ ...base, requestNotice: false })).toBe(false);
    expect(shouldPushRequest({ ...base, hasToken: false })).toBe(false);
    expect(shouldPushRequest({ ...base, lineLinked: false })).toBe(false);
  });
});
