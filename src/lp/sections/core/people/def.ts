import { image, list, LP_LIST_MAX, pickItems, safeUrl, str, strc } from "@/lp/core/kit";
import { defineSection } from "@/lp/core/section-def";
import { ALT_MAX, resolveAlt } from "@/lp/core/seo-alt";

/** 入力の上限(デザイン仕様 2.5)。bio = 紹介文(推奨: カード 80 字・1 人を大きく 140 字・一覧 60 字。表示が長いときは行数で省略する) */
export const PEOPLE_LIMITS = { eyebrow: 24, heading: 24, lead: 60, name: 12, role: 14, bio: 140, fact: 12 } as const;

/** 1 人に付けられる「札」(経験年数・資格・得意なことなど)と SNS のリンクの数 */
export const PEOPLE_FACTS = 3;
export const PEOPLE_LINKS = 2;

/** SNS などのリンクの種類(押す前から行き先が分かるよう、名前は種類で決める) */
export const PEOPLE_LINK_KINDS = ["instagram", "x", "facebook", "youtube", "tiktok", "url"] as const;
export type PeopleLinkKind = (typeof PEOPLE_LINK_KINDS)[number];
export const PEOPLE_LINK_LABELS: Record<PeopleLinkKind, string> = { instagram: "Instagram", x: "X", facebook: "Facebook", youtube: "YouTube", tiktok: "TikTok", url: "Web サイト" };

export type PeopleLink = { kind: PeopleLinkKind; url: string };
/** facts = 札(いつも PEOPLE_FACTS 個。空は出さない)/ links = SNS など(いつも PEOPLE_LINKS 個。URL が空は出さない) */
export type PeopleItem = { name: string; role: string; bio: string; facts: string[]; photo: string | null; photoAlt: string; links: PeopleLink[] };
export type PeopleProps = { eyebrow: string; heading: string; lead: string; items: PeopleItem[] };

export const newPeopleLink = (): PeopleLink => ({ kind: "instagram", url: "" });
export const newPeopleItem = (): PeopleItem => ({
  name: "",
  role: "",
  bio: "",
  facts: Array.from({ length: PEOPLE_FACTS }, () => ""),
  photo: null,
  photoAlt: "",
  links: Array.from({ length: PEOPLE_LINKS }, newPeopleLink),
});

/** SNS のリンクに使ってよい URL(http / https だけ。サイト内の / # は使わない) */
export const snsUrl = (v: unknown): string => {
  const u = safeUrl(v);
  return /^https?:\/\//i.test(u) ? u : "";
};

const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

/** 人・スタッフ: 名前・肩書・紹介文・札(経験年数や資格)・SNS。写真が無くても成り立つ */
export const people = defineSection<"people", PeopleProps>({
  type: "people",
  label: "人・スタッフ",
  description: "お店の人・職人・スタッフを、名前と肩書つきで紹介する",
  variants: [
    { id: "cards", label: "カード" },
    { id: "feature", label: "1 人を大きく" },
    { id: "list", label: "一覧" },
  ],
  // 例の名前・経験年数・資格は「◯」で伏せてある(そのまま公開されても、本当の経歴と誤解されないように)
  defaults: () => ({
    eyebrow: "STAFF",
    heading: "スタッフ紹介",
    lead: "ご相談をうかがうスタッフです。気軽にお声がけください。",
    items: [
      { name: "お名前 ◯◯", role: "代表", bio: "ご来店・ご依頼の窓口をしています。まずはお気軽にご相談ください。", facts: ["経験 ◯ 年", "", ""], photo: null, photoAlt: "", links: [{ kind: "instagram", url: "" }, { kind: "x", url: "" }] },
      { name: "お名前 ◯◯", role: "スタッフ", bio: "丁寧な対応を心がけています。", facts: ["◯◯資格", "", ""], photo: null, photoAlt: "", links: [{ kind: "instagram", url: "" }, { kind: "x", url: "" }] },
      { name: "お名前 ◯◯", role: "スタッフ", bio: "お客様のご要望を、いちばんに考えます。", facts: ["", "", ""], photo: null, photoAlt: "", links: [{ kind: "instagram", url: "" }, { kind: "x", url: "" }] },
    ],
  }),
  normalize: (o, d) => ({
    eyebrow: str(o.eyebrow, PEOPLE_LIMITS.eyebrow, d.eyebrow),
    heading: str(o.heading, PEOPLE_LIMITS.heading, d.heading),
    lead: str(o.lead, PEOPLE_LIMITS.lead, d.lead),
    items: Array.isArray(o.items)
      ? list(o.items, LP_LIST_MAX.people, (x) => ({
          name: str(x.name, PEOPLE_LIMITS.name),
          role: str(x.role, PEOPLE_LIMITS.role),
          bio: str(x.bio, PEOPLE_LIMITS.bio),
          facts: Array.from({ length: PEOPLE_FACTS }, (_, i) => str(arr(x.facts)[i], PEOPLE_LIMITS.fact)),
          photo: image(x.photo),
          photoAlt: strc(x.photoAlt, ALT_MAX),
          links: Array.from({ length: PEOPLE_LINKS }, (_, i) => {
            const l = (arr(x.links)[i] ?? {}) as Record<string, unknown>;
            return { kind: (PEOPLE_LINK_KINDS as readonly unknown[]).includes(l.kind) ? (l.kind as PeopleLinkKind) : "instagram", url: snsUrl(l.url) };
          }),
        }))
      : d.items,
  }),
  needs: [],
  lists: [
    { path: "items", label: "スタッフ", max: LP_LIST_MAX.people, create: newPeopleItem },
  ],
  rich: ["lead", "items.*.bio"],
  // 写真の説明(alt): 自分の説明 → 名前。名前は人の名前なので nearIsPerson を付け、「AI で下書き」には渡さない(公開ページの alt には使う)。一覧(list)は写真なし。名前が空の人は公開ページに出ない(名前があるので見出しは使わない)
  photos: (p, variant) =>
    variant === "list"
      ? []
      : p.items.flatMap((it, i) => (it.name.trim() && it.photo ? [{ path: `items.${i}.photo`, altPath: `items.${i}.photoAlt`, alt: resolveAlt(it.photoAlt, it.name), near: it.name, nearIsPerson: true, label: `${i + 1} 人目` }] : [])),
  recommended: ["items.*.name"],
  factPaths: ["items.*.facts.*"],
  headerLinkLabel: "スタッフ",
  usesImage: (variant) => variant !== "list",
  ai: {
    text: [
      { path: "heading", label: "見出し" },
      { path: "lead", label: "要約" },
    ],
    // 名前・肩書・経験年数や資格(札)・SNS のリンクは事実なので、AI には見せず、書き直させない。紹介文だけを対象にする(人数も変えない)
    list: { key: "items", name: "人", fields: [{ key: "bio", label: "紹介文" }] },
    current: (p) => ({ heading: p.heading, lead: p.lead, items: pickItems(p.items, ["bio"]) }),
    note: "名前・肩書・経験年数や資格・SNS のリンク・写真は、AI は変えません（紹介文だけを書き直します）。",
  },
});
