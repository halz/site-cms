// LP の AI 編集: AI に渡す内容と、AI の答えの形、答えを LP のセクションに当てはめる処理。DB・AI には触らない純関数。
// AI が変えられるのは「文章」「デザイン案の選択」「表示の設定」だけ。写真・ボタンのリンク先 URL・載せるメニューの選択は変えない。
import { z } from "zod";
import { LP_BUTTON_KINDS, LP_SECTIONS, type LpData, type LpSection, type LpSectionType, normalizeLpDoc } from "./lp";

/** パーツ(1 か所の文章)の名前。編集画面の「どこを直すか」に出す。一覧の項目は textParts で番号ごとに足す */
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
  reasons: [
    { path: "heading", label: "見出し" },
    { path: "lead", label: "説明文" },
  ],
  menu: [
    { path: "heading", label: "見出し" },
    { path: "lead", label: "説明文" },
    { path: "note", label: "注記" },
  ],
  campaign: [
    { path: "eyebrow", label: "小見出し" },
    { path: "title", label: "タイトル" },
    { path: "body", label: "説明文" },
    { path: "button.label", label: "ボタンの文字" },
  ],
  staff: [
    { path: "heading", label: "見出し" },
    { path: "lead", label: "説明文" },
  ],
  gallery: [
    { path: "heading", label: "見出し" },
    { path: "lead", label: "説明文" },
  ],
  instagram: [
    { path: "heading", label: "見出し" },
    { path: "lead", label: "説明文" },
    { path: "buttonLabel", label: "ボタンの文字" },
  ],
  // Google の口コミの本文は AI に見せない・変えない(見出し・説明・リンクの文字だけ)
  reviews: [
    { path: "heading", label: "見出し" },
    { path: "lead", label: "説明文" },
    { path: "linkLabel", label: "Google へのリンクの文字" },
  ],
  map: [
    { path: "heading", label: "見出し" },
    { path: "note", label: "補足" },
    { path: "directionsLabel", label: "経路のボタンの文字" },
    { path: "reviewLabel", label: "口コミのボタンの文字" },
  ],
  // お客様の声は、ご感想そのものを AI に書き換えさせない(見出しだけ)
  voices: [{ path: "heading", label: "見出し" }],
  faq: [{ path: "heading", label: "見出し" }],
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

/** 一覧の項目のうち、AI が書き直してよい項目(項目の数は変えない。足したり消したりしない) */
const LIST_PARTS: Partial<Record<LpSectionType, { key: string; name: string; fields: { key: string; label: string }[] }>> = {
  reasons: { key: "items", name: "理由", fields: [{ key: "title", label: "見出し" }, { key: "body", label: "説明" }] },
  faq: { key: "items", name: "質問", fields: [{ key: "q", label: "質問" }, { key: "a", label: "答え" }] },
  gallery: { key: "images", name: "写真", fields: [{ key: "caption", label: "説明" }] },
};

/** そのセクションで AI に直してもらえる場所(固定の文章 + 一覧の項目ごと) */
export function textParts(section: LpSection): { path: string; label: string }[] {
  const lp = LIST_PARTS[section.type];
  const items = lp ? ((section.props as Record<string, unknown>)[lp.key] as Record<string, string>[]) : [];
  return [
    ...LP_TEXT_PARTS[section.type],
    ...(lp ? items.flatMap((_, i) => lp.fields.map((f) => ({ path: `${lp.key}.${i}.${f.key}`, label: `${lp.name} ${i + 1} の${f.label}` }))) : []),
  ];
}

export const LP_AI_QUICK_PROMPTS = ["もっと短く", "やわらかい言い方に", "高級感のある言い方に", "キャンペーンが目立つように", "初めての方に向けて"];

export const LP_AI_INSTRUCTION_MAX = 300;

// ---- AI の答えの形(セクションの種類ごと) ----

const text = (d: string) => z.string().describe(d);
const variant = (t: LpSectionType) => z.enum(LP_SECTIONS[t].variants.map((v) => v.id) as [string, ...string[]]).describe("デザイン案の ID");
const buttonKind = z
  .enum(LP_BUTTON_KINDS)
  .describe("ボタンの行き先。booking = Web 予約、tel = 電話、url = 今の URL のまま、instagram = お店の Instagram、map = Google マップの経路、review = Google の口コミを書くページ");
const items = <T extends z.ZodRawShape>(shape: T, d: string) => z.array(z.object(shape)).describe(`${d}。今の項目と同じ数・同じ順番で返す`);

const PROPOSAL_FIELDS: { [T in LpSectionType]: z.ZodObject } = {
  hero: z.object({ variant: variant("hero"), eyebrow: text("小見出し(短い英字など)"), title: text("キャッチコピー"), lead: text("説明文"), buttonLabel: text("ボタンの文字"), buttonKind }),
  concept: z.object({ variant: variant("concept"), heading: text("見出し"), body: text("本文。改行は \\n") }),
  reasons: z.object({ variant: variant("reasons"), heading: text("見出し"), lead: text("説明文(空でもよい)"), items: items({ title: text("理由の見出し"), body: text("理由の説明") }, "理由") }),
  menu: z.object({ variant: variant("menu"), heading: text("見出し"), lead: text("説明文(空でもよい)"), note: text("注記(空でもよい)"), showDuration: z.boolean().describe("所要時間を表示するか") }),
  campaign: z.object({ variant: variant("campaign"), eyebrow: text("小見出し"), title: text("タイトル"), body: text("説明文"), buttonLabel: text("ボタンの文字"), buttonKind }),
  staff: z.object({ variant: variant("staff"), heading: text("見出し"), lead: text("説明文(空でもよい)") }),
  gallery: z.object({ variant: variant("gallery"), heading: text("見出し"), lead: text("説明文(空でもよい)"), images: items({ caption: text("写真の説明(空でもよい)") }, "写真の説明") }),
  instagram: z.object({
    variant: variant("instagram"),
    heading: text("見出し"),
    lead: text("説明文(空でもよい)"),
    buttonLabel: text("フォローを促すボタンの文字"),
    showButton: z.boolean().describe("Instagram のプロフィールへのボタンを出すか"),
  }),
  reviews: z.object({
    variant: variant("reviews"),
    heading: text("見出し"),
    lead: text("説明文(空でもよい)"),
    linkLabel: text("Google ですべての口コミを見るリンクの文字"),
  }),
  map: z.object({
    variant: variant("map"),
    heading: text("見出し"),
    note: text("補足(空でもよい。例: 駅からの道順)"),
    directionsLabel: text("経路のボタンの文字"),
    reviewLabel: text("口コミを書くボタンの文字"),
    showAddress: z.boolean().describe("住所を表示するか"),
    showReview: z.boolean().describe("口コミを書くボタンを出すか"),
  }),
  voices: z.object({ variant: variant("voices"), heading: text("見出し") }),
  faq: z.object({ variant: variant("faq"), heading: text("見出し"), items: items({ q: text("質問"), a: text("答え") }, "質問と答え") }),
  access: z.object({
    variant: variant("access"),
    heading: text("見出し"),
    note: text("補足(空でもよい)"),
    showHours: z.boolean().describe("営業時間・定休日を表示するか"),
    showMap: z.boolean().describe("Google マップの地図を表示するか"),
  }),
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

/** 今のセクションを、AI の答えと同じ形にする(AI に見せる「今の内容」で、AI が変えてよい項目だけ) */
export function currentFields(s: LpSection): Record<string, unknown> {
  const pickItems = <T extends object>(list: T[], keys: (keyof T)[]) => list.map((x) => Object.fromEntries(keys.map((k) => [k, x[k]])));
  switch (s.type) {
    case "hero":
      return { variant: s.variant, eyebrow: s.props.eyebrow, title: s.props.title, lead: s.props.lead, buttonLabel: s.props.button.label, buttonKind: s.props.button.kind };
    case "concept":
      return { variant: s.variant, heading: s.props.heading, body: s.props.body };
    case "reasons":
      return { variant: s.variant, heading: s.props.heading, lead: s.props.lead, items: pickItems(s.props.items, ["title", "body"]) };
    case "menu":
      return { variant: s.variant, heading: s.props.heading, lead: s.props.lead, note: s.props.note, showDuration: s.props.showDuration };
    case "campaign":
      return { variant: s.variant, eyebrow: s.props.eyebrow, title: s.props.title, body: s.props.body, buttonLabel: s.props.button.label, buttonKind: s.props.button.kind };
    case "staff":
      return { variant: s.variant, heading: s.props.heading, lead: s.props.lead };
    case "gallery":
      return { variant: s.variant, heading: s.props.heading, lead: s.props.lead, images: pickItems(s.props.images, ["caption"]) };
    case "instagram":
      return { variant: s.variant, heading: s.props.heading, lead: s.props.lead, buttonLabel: s.props.buttonLabel, showButton: s.props.showButton };
    case "reviews":
      return { variant: s.variant, heading: s.props.heading, lead: s.props.lead, linkLabel: s.props.linkLabel };
    case "map":
      return {
        variant: s.variant,
        heading: s.props.heading,
        note: s.props.note,
        directionsLabel: s.props.directionsLabel,
        reviewLabel: s.props.reviewLabel,
        showAddress: s.props.showAddress,
        showReview: s.props.showReview,
      };
    case "voices":
      return { variant: s.variant, heading: s.props.heading };
    case "faq":
      return { variant: s.variant, heading: s.props.heading, items: pickItems(s.props.items, ["q", "a"]) };
    case "access":
      return { variant: s.variant, heading: s.props.heading, note: s.props.note, showHours: s.props.showHours, showMap: s.props.showMap };
    case "cta":
      return { variant: s.variant, heading: s.props.heading, body: s.props.body, buttonLabel: s.props.button.label, buttonKind: s.props.button.kind };
  }
}

/** パーツの場所(props の中の path)を、AI の答えの項目名にする */
const PART_FIELD: Record<string, string> = { "button.label": "buttonLabel" };
export const partField = (path: string) => PART_FIELD[path] ?? path;

const isObj = (v: unknown): v is Record<string, unknown> => Boolean(v) && typeof v === "object" && !Array.isArray(v);
const getAt = (o: unknown, path: string): unknown => path.split(".").reduce<unknown>((x, k) => (x && typeof x === "object" ? (x as Record<string, unknown>)[k] : undefined), o);

/**
 * 今の値(cur)に、AI の答え(ans)のうち「同じ場所・同じ型」の値だけを重ねる。
 * 一覧は今の項目の数のまま(AI が増やした項目は使わない。足りない項目は今のまま)
 */
function mergeSameShape(cur: unknown, ans: unknown): unknown {
  if (Array.isArray(cur)) return cur.map((x, i) => mergeSameShape(x, Array.isArray(ans) ? ans[i] : undefined));
  if (isObj(cur)) return Object.fromEntries(Object.entries(cur).map(([k, v]) => [k, mergeSameShape(v, isObj(ans) ? ans[k] : undefined)]));
  return typeof ans === typeof cur ? ans : cur;
}

/** cur の path の場所だけを v にする(型が違えば変えない) */
function setAt(cur: unknown, keys: string[], v: unknown): unknown {
  if (!keys.length) return typeof v === typeof cur ? v : cur;
  const [k, ...rest] = keys;
  if (Array.isArray(cur)) return /^\d+$/.test(k) && Number(k) < cur.length ? cur.map((x, i) => (i === Number(k) ? setAt(x, rest, v) : x)) : cur;
  if (isObj(cur) && k in cur) return { ...cur, [k]: setAt(cur[k], rest, v) };
  return cur;
}

/**
 * AI の 1 案を、今のセクションに当てはめる。
 * part を指定したときは、その 1 か所の文章だけを変える(AI がほかを変えていても使わない)。
 * 写真・URL・載せるメニュー・期間・お客様の声は今のまま。最後に保存のときと同じ検査(normalizeLpDoc)を通す
 */
export function applyProposal(section: LpSection, fields: Record<string, unknown>, part: string | null): LpSection {
  const cur = currentFields(section);
  const merged = (part === null ? mergeSameShape(cur, fields) : setAt(cur, partField(part).split("."), getAt(fields, partField(part)))) as Record<string, unknown>;
  const p = section.props as Record<string, unknown>;
  const button = p.button as { label: string; kind: string; url: string } | undefined;
  // URL のボタンに URL が無いなら、AI が URL にしても今の行き先のまま
  const kind = (k: unknown) => (k === "url" && !button?.url ? button?.kind : k);
  const props: Record<string, unknown> = { ...p };
  for (const [k, v] of Object.entries(merged)) {
    if (k === "variant") continue;
    // button を持つセクション(メインビジュアルなど)のボタンの文字・行き先。Instagram の buttonLabel はそのまま props に入れる
    if (k === "buttonLabel" && button) props.button = { ...(props.button as object), label: v };
    else if (k === "buttonKind" && button) props.button = { ...(props.button as object), kind: kind(v) };
    // 一覧は、項目ごとに AI が変えてよい項目だけを重ねる(写真の URL などは今のまま)
    else if (Array.isArray(v)) props[k] = (p[k] as Record<string, unknown>[]).map((item, i) => ({ ...item, ...(v[i] as object) }));
    else props[k] = v;
  }
  const next = { ...section, variant: part === null ? (merged.variant as string) : section.variant, props };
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
- 一覧(items・images)は、今と同じ数・同じ順番で返す。項目を足したり消したりしない。
- variant(デザイン案)は、指示が見た目に関わるときだけ変えてよい。選べる ID は渡した一覧の中だけ。`;

/** AI に渡す本文 */
export function lpAiPrompt(input: { section: LpSection; part: string | null; instruction: string; data: Pick<LpData, "shop" | "menus">; pageTitle: string }): string {
  const { section, part, instruction, data } = input;
  const def = LP_SECTIONS[section.type];
  const partLabel = part ? textParts(section).find((x) => x.path === part)?.label : null;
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
