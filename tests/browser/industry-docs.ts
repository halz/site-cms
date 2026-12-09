// 業種向けセクションのブラウザテストが共有する、ページの内容の作り方
import { sec } from "./rhythm-docs";

export const THEME = (style: string, color: unknown = { kind: "style" }) => ({ style, color, density: "normal", font: "sans" });
export const PIXEL = "/site-assets/00000000000000000000000000000001";
export const WIDTHS = [320, 390, 1100, 1920] as const;
export const TYPES = ["service", "notes", "area", "clients"] as const;
export const VARIANTS: Record<(typeof TYPES)[number], string[]> = { service: ["cards", "list", "photo"], notes: ["box", "cards", "accordion"], area: ["tags", "tiers", "list"], clients: ["names", "logos", "kinds"] };

// ---- 内容の作り方 ----
export const svcItem = (i: number, photo = false) => ({ name: `サービス ${i + 1}`, desc: "どんなサービスかを、少し長めに書きます。".repeat(2), tags: ["出張可", i % 2 ? "要予約" : "", "", ""], image: photo && i % 2 === 0 ? PIXEL : null });
export const noteItem = (i: number) => ({ title: `注意事項 ${i + 1}`, body: "前日までのご連絡をお願いします。".repeat(3), important: i % 2 === 0 });
export const group = (i: number, places: number) => ({ label: `エリア ${i + 1}`, note: i === 0 ? "出張費なし" : "", places: Array.from({ length: places }, (_, k) => `地名${i + 1}-${k + 1}`).join("、") });
export const clientItem = (i: number, logo = false) => ({ name: `お取引先 ${i + 1}`, kind: ["法人", "自治体", ""][i % 3], logo: logo && i % 2 === 0 ? PIXEL : null });

/** 4 種類 × 3 デザイン案(12 セクション)。見出しは「T-種類-案」 */
export const matrix = () =>
  TYPES.flatMap((type) =>
    VARIANTS[type].map((variant) => {
      const heading = `T-${type}-${variant}`;
      const id = `${type}-${variant}`;
      if (type === "service") return sec(type, id, variant, { heading, lead: "ご要望に合わせて選べます", footnote: "料金は税込です。", items: Array.from({ length: 5 }, (_, i) => svcItem(i, variant === "photo")) });
      if (type === "notes") return sec(type, id, variant, { heading, lead: "ご予約の前にお読みください", items: Array.from({ length: 3 }, (_, i) => noteItem(i)) });
      if (type === "area") return sec(type, id, variant, { heading, lead: "出張でうかがいます", footnote: "上記以外もご相談ください。", groups: [group(0, 5), group(1, 3), group(2, 1)] });
      return sec(type, id, variant, { heading, lead: "お取引先の一部です", footnote: "掲載の許可をいただいています。", items: Array.from({ length: 7 }, (_, i) => clientItem(i, variant === "logos")) });
    }),
  );

export const FREEZE = "[data-lp-root] *{opacity:1 !important;transform:none !important;transition:none !important;animation:none !important}";

