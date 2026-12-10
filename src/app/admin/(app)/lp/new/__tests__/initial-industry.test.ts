// 見本を選ぶ画面の最初の業種(URL の ?industry= を、再読み込みで失わない)
import { describe, expect, it } from "vitest";
import { initialIndustry } from "../initial-industry";

const known = ["salon", "sign", "restaurant"];
const run = (industryParam: string | undefined, templateIndustry: string | null, siteIndustry: string | null) => initialIndustry({ industryParam, templateIndustry, siteIndustry, knownIndustries: known });

describe("initialIndustry", () => {
  it("?industry=all は、サイトの業種があっても「すべて」(再読み込みで絞り込みへ戻らない)", () => {
    expect(run("all", null, "salon")).toBe("all");
  });
  it("?industry=all は、見本が選ばれていても「すべて」", () => {
    expect(run("all", "restaurant", "salon")).toBe("all");
  });
  it("?industry=<業種> はその業種。見本が別の業種なら、見本の業種(選んだ見本を見えなくしない)", () => {
    expect(run("restaurant", null, "salon")).toBe("restaurant");
    expect(run("salon", "restaurant", null)).toBe("restaurant");
    expect(run("salon", "salon", null)).toBe("salon");
  });
  it("?industry= が無い: 見本の業種 → サイトの業種 → すべて", () => {
    expect(run(undefined, "restaurant", "salon")).toBe("restaurant");
    expect(run(undefined, null, "salon")).toBe("salon");
    expect(run(undefined, null, null)).toBe("all");
  });
  it("知らない業種の名前は無いものとして扱う", () => {
    expect(run("hair", null, "salon")).toBe("salon");
    expect(run("sign", null, "salon")).toBe("sign");
    expect(run("", null, null)).toBe("all");
  });
});
