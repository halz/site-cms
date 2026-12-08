// 見本を選ぶ画面の、最初の業種(URL の ?industry= ・?template= とサイトの業種から決める)。純粋な関数

/**
 * 決め方:
 *  - ?industry=all は「すべて」(選んだ見本があっても、すべてのまま。再読み込みで業種の絞り込みへ戻さない)
 *  - ?industry=<業種> は、その業種。ただし URL の見本が別の業種のときは、見本の業種を優先する(選んだ見本を見えなくしない)
 *  - ?industry= が無いときは、URL の見本の業種 → サイトの業種 → 「すべて」
 * 知らない業種の名前は、無いものとして扱う
 */
export function initialIndustry(args: { industryParam: string | undefined; templateIndustry: string | null; siteIndustry: string | null; knownIndustries: readonly string[] }): string {
  const wanted = args.industryParam === "all" ? "all" : args.knownIndustries.find((i) => i === args.industryParam);
  if (wanted === "all") return "all";
  if (wanted) return args.templateIndustry && args.templateIndustry !== wanted ? args.templateIndustry : wanted;
  return args.templateIndustry ?? args.siteIndustry ?? "all";
}
