// LP の AI 編集: AI に渡す内容と、AI の答えの形、答えを LP のセクションに当てはめる処理。DB・AI には触らない純関数。
// AI が変えられるのは「文章」「デザイン案の選択」「表示の設定」だけ。写真・ボタンのリンク先 URL・載せるメニューの選択は変えない。
import { z } from "zod";
import { LP_SECTIONS, type LpData, type LpSection, type LpSectionType, normalizeLpDoc } from "./lp";

/** パーツ(1 か所の文章)の名前。編集画面の「どこを直すか」に出す */
export const LP_TEXT_PARTS: { [T in LpSectionType]: { path: string; label: string }[] } = {
  hero: [
    { path: "eyebrow", label: "小見出し" },
    { path: "title", label: "キャッチコピー" },
    { path: "lead", label: "説明文" },
    { path: "button.label", label: "ボタンの文字" },
  ],
  concept: [
    { path: "heading", label: "見出し" },
    { path: "body", label: "本文" },
  ],
  menu: [
    { path: "heading", label: "見出し" },
    { path: "lead", label: "説明文" },
    { path: "note", label: "注記" },
  ],
  access: [
    { path: "heading", label: "見出し" },
    { path: "note", label: "補足" },
  ],
  cta: [
    { path: "heading", label: "見出し" },
    { path: "body", label: "説明文" },
    { path: "button.label", label: "ボタンの文字" },
  ],
};

export const LP_AI_QUICK_PROMPTS = ["もっと短く", "やわらかい言い方に", "高級感のある言い方に", "キャンペーンが目立つように", "初めての方に向けて"];

export const LP_AI_INSTRUCTION_MAX = 300;

// ---- AI の答えの形(セクションの種類ごと) ----

const text = (d: string) => z.string().describe(d);
const variant = (t: LpSectionType) => z.enum(LP_SECTIONS[t].variants.map((v) => v.id) as [string, ...string[]]).describe("デザイン案の ID");
const buttonKind = z.enum(["booking", "tel", "url"]).describe("ボタンの行き先。booking = Web 予約、tel = 電話、url = 今の URL のまま");

const PROPOSAL_FIELDS: { [T in LpSectionType]: z.ZodObject } = {
  hero: z.object({ variant: variant("hero"), eyebrow: text("小見出し(短い英字など)"), title: text("キャッチコピー"), lead: text("説明文"), buttonLabel: text("ボタンの文字"), buttonKind }),
  concept: z.object({ variant: variant("concept"), heading: text("見出し"), body: text("本文。改行は \\n") }),
  menu: z.object({ variant: variant("menu"), heading: text("見出し"), lead: text("説明文(空でもよい)"), note: text("注記(空でもよい)"), showDuration: z.boolean().describe("所要時間を表示するか") }),
  access: z.object({ variant: variant("access"), heading: text("見出し"), note: text("補足(空でもよい)"), showHours: z.boolean().describe("営業時間・定休日を表示するか") }),
  cta: z.object({ variant: variant("cta"), heading: text("見出し"), body: text("説明文"), buttonLabel: text("ボタンの文字"), buttonKind }),
};

/** AI の答えの形: 3 つの案。それぞれに短い説明(summary)を付ける */
export function proposalSchema(type: LpSectionType) {
  return z.object({
    proposals: z
      .array(z.object({ summary: z.string().describe("この案の特徴を 20 文字程度で(例: 短く言い切る)"), fields: PROPOSAL_FIELDS[type] }))
      .describe("3 つの案"),
  });
}

export type LpAiProposalAnswer = { proposals: { summary: string; fields: Record<string, unknown> }[] };

/** 今のセクションを、AI の答えと同じ形にする(AI に見せる「今の内容」) */
export function currentFields(s: LpSection): Record<string, unknown> {
  switch (s.type) {
    case "hero":
      return { variant: s.variant, eyebrow: s.props.eyebrow, title: s.props.title, lead: s.props.lead, buttonLabel: s.props.button.label, buttonKind: s.props.button.kind };
    case "concept":
      return { variant: s.variant, heading: s.props.heading, body: s.props.body };
    case "menu":
      return { variant: s.variant, heading: s.props.heading, lead: s.props.lead, note: s.props.note, showDuration: s.props.showDuration };
    case "access":
      return { variant: s.variant, heading: s.props.heading, note: s.props.note, showHours: s.props.showHours };
    case "cta":
      return { variant: s.variant, heading: s.props.heading, body: s.props.body, buttonLabel: s.props.button.label, buttonKind: s.props.button.kind };
  }
}

/** パーツの場所(props の中の path)を、AI の答えの項目名にする */
const PART_FIELD: Record<string, string> = { "button.label": "buttonLabel" };
export const partField = (path: string) => PART_FIELD[path] ?? path;

/**
 * AI の 1 案を、今のセクションに当てはめる。
 * part を指定したときは、その 1 か所の文章だけを変える(AI がほかを変えていても使わない)。
 * 写真・URL・載せるメニューは今のまま。最後に保存のときと同じ検査(normalizeLpDoc)を通す
 */
export function applyProposal(section: LpSection, fields: Record<string, unknown>, part: string | null): LpSection {
  const cur = currentFields(section);
  const pick = (k: string) => {
    if (part !== null && k !== partField(part)) return cur[k];
    const v = fields[k];
    return typeof v === typeof cur[k] ? v : cur[k];
  };
  const p = section.props as Record<string, unknown>;
  const button = p.button as { label: string; kind: string; url: string } | undefined;
  // URL のボタンに URL が無いなら、AI が URL にしても今の行き先のまま
  const kind = (k: unknown) => (k === "url" && !button?.url ? button?.kind : k);
  const props: Record<string, unknown> = { ...p };
  for (const k of Object.keys(cur)) {
    if (k === "variant") continue;
    if (k === "buttonLabel") props.button = { ...(props.button as object), label: pick(k) };
    else if (k === "buttonKind") props.button = { ...(props.button as object), kind: kind(pick(k)) };
    else props[k] = pick(k);
  }
  const next = { ...section, variant: part === null ? (pick("variant") as string) : section.variant, props };
  const [normalized] = normalizeLpDoc({ sections: [next] }).sections;
  return { ...normalized, id: section.id } as LpSection;
}

/** AI への指示文(システム側)。お客様の個人情報は含めない */
export const LP_AI_SYSTEM = `あなたは日本の美容室の LP(ホームページの 1 ページ)の文章を整える編集者です。
指示に合わせて、渡されたセクションの案を 3 つ作ってください。3 つは方向性を少しずつ変えてください。
守ること:
- 日本語で、読みやすく自然に。誇大な表現・根拠のない No.1 表現・医療的な効果の断定は使わない。
- 料金・割引率・期間・店名・住所などの事実は、指示か「店の情報」にあるものだけを使う。新しい数字を作らない。
- HTML や記号での装飾は使わない。改行は \\n。
- 見出しは短く(目安 25 文字以内)、ボタンの文字は 12 文字以内。
- 指定された「直す場所」があれば、そこだけを変え、ほかの項目は今の値をそのまま返す。
- variant(デザイン案)は、指示が見た目に関わるときだけ変えてよい。選べる ID は渡した一覧の中だけ。`;

/** AI に渡す本文 */
export function lpAiPrompt(input: { section: LpSection; part: string | null; instruction: string; data: Pick<LpData, "shop" | "menus">; pageTitle: string }): string {
  const { section, part, instruction, data } = input;
  const def = LP_SECTIONS[section.type];
  const partLabel = part ? LP_TEXT_PARTS[section.type].find((x) => x.path === part)?.label : null;
  const menus = data.menus.slice(0, 40).map((m) => `${m.name}: ${m.price}円`).join("\n");
  return [
    `# ページ\n${input.pageTitle}`,
    `# 店の情報\n店名: ${data.shop.name}\n${menus ? `メニュー:\n${menus}` : ""}`,
    `# セクション\n種類: ${def.label}\n選べるデザイン案: ${def.variants.map((v) => `${v.id}(${v.label})`).join("、")}`,
    `# 今の内容(JSON)\n${JSON.stringify(currentFields(section))}`,
    `# 直す場所\n${partLabel ? `${partLabel}(${partField(part!)}) だけ` : "このセクション全体"}`,
    `# 指示\n${instruction.slice(0, LP_AI_INSTRUCTION_MAX)}`,
  ].join("\n\n");
}
