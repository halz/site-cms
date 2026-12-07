import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ACTION_LABELS, actorKind, actorLabel, AUDIT_CATEGORIES, AUDIT_CATEGORY_LABELS, AUDIT_CURRENT_CATEGORIES, AUDIT_LEGACY_CATEGORIES, auditCsv, auditSummary, auditTargetHref, categoryOf, diffFields, effectiveCategory } from "../audit";

describe("categoryOf", () => {
  it("action の接頭辞でカテゴリを決める", () => {
    expect(categoryOf("login.failure")).toBe("login");
    expect(categoryOf("logout")).toBe("login");
    expect(categoryOf("member.login")).toBe("login");
    expect(categoryOf("sale.void")).toBe("business");
    expect(categoryOf("export.sales")).toBe("business");
    expect(categoryOf("stocktake.close")).toBe("inventory");
    expect(categoryOf("checkin.self")).toBe("reservation");
    expect(categoryOf("subscription.start")).toBe("customer");
    expect(categoryOf("permissions.update")).toBe("settings");
    expect(categoryOf("system.daily")).toBe("system");
    expect(categoryOf("unknown.thing")).toBe("system");
  });

  it("操作名のある action は system 以外なら意図したカテゴリに入る", () => {
    for (const a of Object.keys(ACTION_LABELS)) {
      expect(AUDIT_CATEGORIES).toContain(categoryOf(a));
      if (!a.startsWith("system.")) expect(categoryOf(a), a).not.toBe("system");
    }
  });
});

describe("分類(サイト作成の操作に合う名前)", () => {
  it("LP の操作は「サイト」。サロン時代の分類は、読むために残してあるだけ", () => {
    expect(categoryOf("lp.publish")).toBe("site");
    expect(categoryOf("lp.edit")).toBe("site");
    expect(categoryOf("export.audit")).toBe("settings");
    expect(AUDIT_CURRENT_CATEGORIES).toEqual(["site", "login", "settings", "system"]);
    expect([...AUDIT_LEGACY_CATEGORIES]).toEqual(["reservation", "customer", "business", "inventory"]);
    expect([...AUDIT_CATEGORIES].sort()).toEqual([...AUDIT_CURRENT_CATEGORIES, ...AUDIT_LEGACY_CATEGORIES].sort());
    for (const c of AUDIT_CATEGORIES) expect(AUDIT_CATEGORY_LABELS[c]).toBeTruthy();
    expect(AUDIT_CATEGORY_LABELS.site).toBe("サイト");
  });

  it("保存済みの記録(DB の category 列)は、いまの分類で見せるが、サロン時代の分類もそのまま読める", () => {
    // 以前は「経営」として保存されていた LP の操作は、「サイト」として見える
    expect(effectiveCategory("lp.publish", "business")).toBe("site");
    expect(effectiveCategory("export.audit", "business")).toBe("settings");
    // サロン時代の操作は、保存された分類のまま
    expect(effectiveCategory("sale.create", "business")).toBe("business");
    expect(effectiveCategory("reservation.create", "reservation")).toBe("reservation");
    expect(effectiveCategory("inventory.adjust", "inventory")).toBe("inventory");
    expect(effectiveCategory("subscription.start", "customer")).toBe("customer");
    // 保存された分類が未知なら system
    expect(effectiveCategory("sale.create", "unknown")).toBe("system");
  });

  it("CSV の分類も、いまの分類の名前になる", () => {
    const csv = auditCsv([
      { createdAt: "2026-11-14T01:00:00.000Z", category: "business", actor: "owner", action: "lp.publish", targetType: "lp", targetId: 1, details: null },
      { createdAt: "2026-11-14T01:00:00.000Z", category: "business", actor: "owner", action: "sale.create", targetType: "sale", targetId: 2, details: null },
    ]);
    expect(csv).toContain("サイト,オーナー");
    expect(csv).toContain("経営,オーナー");
  });
});

describe("actor", () => {
  it("種類と表示名", () => {
    expect(actorKind("owner")).toBe("owner");
    expect(actorKind("customer:12")).toBe("customer");
    expect(actorLabel("customer:12")).toBe("お客様（#12）");
    expect(actorLabel("staff")).toBe("スタッフ");
    expect(actorLabel("system")).toBe("システム");
  });
});

describe("diffFields", () => {
  it("変わった項目だけ返す", () => {
    expect(diffFields({ a: 1, b: "x", c: [1] }, { a: 2, b: "x", c: [1], d: true })).toEqual({ a: [1, 2], d: [null, true] });
  });
  it("改行コードの違いは変更にしない", () => {
    expect(diffFields({ t: "a\nb" }, { t: "a\r\nb" })).toEqual({});
  });
  it("秘密の値と omit は値を残さない", () => {
    const d = diffFields({ lineChannelSecret: "s1", messagingToken: "t1", note: "a" }, { lineChannelSecret: "s2", messagingToken: "t2", note: "a" });
    expect(JSON.stringify(d)).not.toContain("s2");
    expect(JSON.stringify(d)).not.toContain("t1");
    expect(Object.keys(d).sort()).toEqual(["lineChannelSecret", "messagingToken"]);
    expect(diffFields({ x: 1 }, { x: 2 }, { omit: ["x"] })).toEqual({ x: ["(変更前)", "(変更あり)"] });
    expect(diffFields({ x: 1, y: 1 }, { x: 2, y: 2 }, { ignore: ["y"] })).toEqual({ x: [1, 2] });
  });
});

describe("auditCsv", () => {
  it("BOM 付きでカンマ・引用符をエスケープする", () => {
    const csv = auditCsv([{ createdAt: "2026-11-14T01:00:00.000Z", category: "login", actor: "owner", action: "login.success", targetType: "session", targetId: null, details: { ip: "1.2.3.4", note: 'a,"b"' } }]);
    expect(csv.startsWith("﻿日時,")).toBe(true);
    expect(csv).toContain("ログイン,オーナー,管理画面にログイン,login.success,session,,");
    expect(csv).toContain('""note"":""a,\\""b\\""""');
  });
});

describe("auditSummary / auditTargetHref", () => {
  it("主な値を短くまとめる", () => {
    expect(auditSummary({ name: "カラー", changes: { price: [1, 2], active: [true, false] } })).toBe("カラー ・ 変更: 料金・使用中");
    expect(auditSummary({ failures: 3, ip: "1.2.3.4" })).toBe("連続失敗回数 3 ・ IP アドレス 1.2.3.4");
    expect(auditSummary({ date: "2026-11-14", start: "10:00", menus: ["カット", "カラー"] })).toBe("2026-11-14 10:00 ・ カット、カラー");
    expect(auditSummary(null)).toBe("");
  });
  it("対象へのリンク: 画面がある LP だけ。無い画面(予約・顧客・在庫など)は押せるリンクにしない", () => {
    expect(auditTargetHref("lp.edit", "lp", 3)).toBe("/admin/lp/3");
    expect(auditTargetHref("lp.delete", "lp", 3)).toBeNull(); // 削除したページは開けない
    for (const [action, type] of [
      ["reservation.update", "reservation"],
      ["customer.update", "customer"],
      ["inventory.category_add", "inventory"],
      ["inventory.update", "inventory"],
      ["purchase.create", "purchase"],
      ["stocktake.create", "stocktake"],
      ["supplier.update", "supplier"],
      ["promotion.update", "promotion"],
      ["menu.update", "menu"],
    ] as const) {
      expect(auditTargetHref(action, type, 3), `${action}`).toBeNull();
    }
    expect(auditTargetHref("login.success", "session", null)).toBeNull();
  });
  it("対象へのリンクは、管理画面に実在する画面を指す(404 にならない)", () => {
    const root = join(process.cwd(), "src/app/admin/(app)");
    const exists = (href: string) => {
      const path = href.replace(/^\/admin\//, "").split("/");
      // 動的な区間([id])も 1 区間として数える
      const walk = (dir: string, rest: string[]): boolean => {
        if (!rest.length) return existsSync(join(dir, "page.tsx"));
        const [head, ...tail] = rest;
        if (existsSync(join(dir, head)) && walk(join(dir, head), tail)) return true;
        return readdirSync(dir, { withFileTypes: true }).some((e) => e.isDirectory() && /^\[.+\]$/.test(e.name) && walk(join(dir, e.name), tail));
      };
      return walk(root, path);
    };
    for (const type of ["reservation", "customer", "inventory", "purchase", "stocktake", "supplier", "promotion", "lp", "menu"]) {
      const href = auditTargetHref(`${type}.update`, type, 7);
      if (href) expect(exists(href), href).toBe(true);
    }
  });
});
