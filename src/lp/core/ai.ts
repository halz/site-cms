// LP の AI 編集: AI に渡す内容と、AI の答えを LP のセクションに当てはめる処理。DB・AI には触らない純関数。
// AI が変えられるのは「文章」「デザイン案の選択」「表示の設定」だけ。写真・ボタンのリンク先 URL・載せるメニューの選択は変えない。
// 種類ごとの「直してもらえる場所」「今の内容」は、それぞれの定義(src/lp/sections/**/def.ts の ai)に書く。
// AI の答えの形(zod)は src/lp/sections/ai-schemas.ts(ここでは zod を読まない。編集画面のブラウザ側からも使うため)
import { keepKnownLinks, mapRichStrings } from "./rich";
import { LP_SECTION_TYPES, LP_SECTIONS, type LpData, type LpSection, type LpSectionType, normalizeLpDoc, sectionDef } from "./doc";

/** パーツ(1 か所の文章)の名前。編集画面の「どこを直すか」に出す。一覧の項目は textParts で番号ごとに足す */
export const LP_TEXT_PARTS = Object.fromEntries(LP_SECTION_TYPES.map((t) => [t, [...sectionDef(t).ai.text]])) as { [T in LpSectionType]: { path: string; label: string }[] };

/** そのセクションで AI に直してもらえる場所(固定の文章 + 一覧の項目ごと) */
export function textParts(section: LpSection): { path: string; label: string }[] {
  // 一覧の項目のうち、AI が書き直してよい項目(項目の数は変えない。足したり消したりしない)
  const lp = sectionDef(section.type).ai.list;
  const items = lp ? ((section.props as Record<string, unknown>)[lp.key] as Record<string, string>[]) : [];
  return [
    ...LP_TEXT_PARTS[section.type],
    ...(lp ? items.flatMap((_, i) => lp.fields.map((f) => ({ path: `${lp.key}.${i}.${f.key}`, label: `${lp.name} ${i + 1} の${f.label}` }))) : []),
    ...(sectionDef(section.type).ai.parts?.(section.props as Record<string, unknown>) ?? []),
  ];
}

export const LP_AI_QUICK_PROMPTS = ["もっと短く", "やわらかい言い方に", "高級感のある言い方に", "キャンペーンが目立つように", "初めての方に向けて"];

export const LP_AI_INSTRUCTION_MAX = 300;

export type LpAiProposalAnswer = { proposals: { summary: string; fields: Record<string, unknown> }[] };

/** 今のセクションを、AI の答えと同じ形にする(AI に見せる「今の内容」で、AI が変えてよい項目だけ) */
export function currentFields(s: LpSection): Record<string, unknown> {
  return { variant: s.variant, ...sectionDef(s.type).ai.current(s.props) };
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

/**
 * 元の値(orig)に、AI の答え(ai)を重ねる。一覧は項目ごと・入れ子の一覧も同じように重ね、AI の答えに無い項目(写真・価格など)は元のまま
 */
function overlay(orig: unknown, ai: unknown): unknown {
  if (Array.isArray(orig)) return orig.map((x, i) => overlay(x, Array.isArray(ai) ? ai[i] : undefined));
  if (isObj(orig)) return isObj(ai) ? { ...orig, ...Object.fromEntries(Object.entries(ai).map(([k, v]) => [k, k in orig ? overlay(orig[k], v) : v])) } : orig;
  return ai === undefined ? orig : ai;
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
    else if (Array.isArray(v) && Array.isArray(p[k])) props[k] = overlay(p[k], v);
    else props[k] = v;
  }
  const next = { ...section, variant: part === null ? (merged.variant as string) : section.variant, props };
  const [normalized] = normalizeLpDoc({ sections: [next] }).sections;
  // 太字・リンクを使える欄: 保存と同じ検査(使えない行き先は落ちる)のうえで、元の文章に無い行き先は外す(AI に行き先を作らせない。太字はそのまま)
  const props2 = mapRichStrings(normalized.props, sectionDef(section.type).rich, (v, path) => {
    const orig = getAt(section.props, path);
    return keepKnownLinks(typeof orig === "string" ? orig : "", v);
  });
  return { ...normalized, props: props2, id: section.id } as LpSection;
}

/**
 * AI への指示文(システム側)。お客様の個人情報は含めない。
 * persona = どんなお店の LP か(例: 「日本のカフェ」。載っているアプリが決める)
 */
export const lpAiSystem = (persona: string) => `あなたは${persona}の LP(ホームページの 1 ページ)の文章を整える編集者です。
指示に合わせて、渡されたセクションの案を 3 つ作ってください。3 つは方向性を少しずつ変えてください。
守ること:
- 日本語で、読みやすく自然に。誇大な表現・根拠のない No.1 表現・医療的な効果の断定は使わない。
- 料金・割引率・期間・店名・住所などの事実は、指示か「店の情報」にあるものだけを使う。新しい数字を作らない。
- HTML は使わない。改行は \\n。今の内容にある **太字** と [文字](URL) の記号は、そのまま残す(消さない・増やさない)。リンクの URL を新しく作らない。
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
    `# セクション\n種類: ${def.label}\n選べるデザイン案: ${def.variants.filter((v) => !v.aiHidden).map((v) => `${v.id}(${v.label})`).join("、")}`,
    `# 今の内容(JSON)\n${JSON.stringify(currentFields(section))}`,
    `# 直す場所\n${partLabel ? `${partLabel}(${partField(part!)}) だけ` : "このセクション全体"}`,
    `# 指示\n${instruction.slice(0, LP_AI_INSTRUCTION_MAX)}`,
  ].join("\n\n");
}
