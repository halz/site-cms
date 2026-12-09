import { INDUSTRY_HEAD } from "@/lp/core/industry";
import { bool, list, LP_LIST_MAX, pickItems, str } from "@/lp/core/kit";
import { defineSection } from "@/lp/core/section-def";

/** 入力の上限(デザイン仕様 4.1) */
export const NOTES_LIMITS = { ...INDUSTRY_HEAD, title: 24, body: 200 } as const;

/** important = 「重要」の印(左の太い線と「重要」の札。色だけに頼らず、文字でも示す) */
export type NotesItem = { title: string; body: string; important: boolean };
export type NotesProps = { eyebrow: string; heading: string; lead: string; items: NotesItem[] };

export const newNotesItem = (): NotesItem => ({ title: "", body: "", important: false });

/** 公開ページに出る項目(見出しも本文も空の項目は出さない。表示と余白の数え方が同じ判定を使う) */
export const notesFilled = (x: Pick<NotesItem, "title" | "body">): boolean => Boolean(x.title.trim() || x.body.trim());

/** 注意事項: キャンセル・お支払い・対応できないことなど、先にお伝えしたいことを並べる(枠・カード・開閉) */
export const notes = defineSection<"notes", NotesProps>({
  type: "notes",
  label: "注意事項",
  description: "キャンセル・お支払い・条件など、先にお伝えしたいことを並べる",
  variants: [
    { id: "box", label: "枠" },
    { id: "cards", label: "カード" },
    { id: "accordion", label: "開いて読む" },
  ],
  // 例の日数・割合は「◯」で伏せてある(そのまま公開されても、本当の条件と誤解されないように)
  defaults: () => ({
    eyebrow: "NOTICE",
    heading: "ご注意",
    lead: "ご利用の前に、お読みください。",
    items: [
      { title: "注意事項 A", body: "◯◯について書きます。◯日前まで・◯%など、数字は店ごとに入れます。", important: false },
      { title: "注意事項 B", body: "◯◯について書きます。◯日前まで・◯%など、数字は店ごとに入れます。", important: false },
    ],
  }),
  normalize: (o, d) => ({
    eyebrow: str(o.eyebrow, NOTES_LIMITS.eyebrow, d.eyebrow),
    heading: str(o.heading, NOTES_LIMITS.heading, d.heading),
    lead: str(o.lead, NOTES_LIMITS.lead, d.lead),
    items: Array.isArray(o.items)
      ? list(o.items, LP_LIST_MAX.notes, (x) => ({
          title: str(x.title, NOTES_LIMITS.title),
          body: str(x.body, NOTES_LIMITS.body),
          important: bool(x.important, false),
        }))
      : d.items,
  }),
  needs: [],
  lists: [{ path: "items", label: "注意事項", max: LP_LIST_MAX.notes, create: newNotesItem }],
  rich: ["lead", "items.*.body"],
  headerLinkLabel: "ご注意",
  addGroup: "industry",
  ai: {
    text: [
      { path: "heading", label: "見出し" },
      { path: "lead", label: "要約" },
    ],
    // 見出し(事実の名前)・重要の印は変えない。本文の言い回しだけを対象にする(数字・期限・割合は変えない)
    list: { key: "items", name: "注意事項", fields: [{ key: "body", label: "本文" }] },
    current: (p) => ({ heading: p.heading, lead: p.lead, items: pickItems(p.items, ["body"]) }),
    note: "注意事項の見出し・「重要」の印は、AI は変えません。本文は言い回しだけを直し、数字・期限・割合・条件は、そのままにします。",
  },
});
