import { INDUSTRY_FOOTNOTE_MAX, INDUSTRY_HEAD, splitPlaces, unifyPlaces } from "@/lp/core/industry";
import { list, LP_LIST_MAX, str } from "@/lp/core/kit";
import { defineSection } from "@/lp/core/section-def";

/** 入力の上限(デザイン仕様 5.1)。places = 1 グループの地名の欄(読点・カンマ・改行で区切る 1 つの文章。全体で 400 文字) */
export const AREA_LIMITS = { ...INDUSTRY_HEAD, footnote: INDUSTRY_FOOTNOTE_MAX, label: 12, note: 20, places: 400 } as const;

export type AreaGroup = { label: string; note: string; places: string };
export type AreaProps = { eyebrow: string; heading: string; lead: string; footnote: string; groups: AreaGroup[] };

export const newAreaGroup = (): AreaGroup => ({ label: "", note: "", places: "" });

/** 公開ページに出るグループ(地名が 1 か所以上あるもの。見出しだけのグループは出さない)と、その地名(同じ名前は 1 つ・40 か所まで。1 か所の文字は切らない)。表示と余白の数え方が同じ関数を使う */
export function areaShown(groups: readonly AreaGroup[]): { group: AreaGroup; i: number; places: string[] }[] {
  return groups.map((group, i) => ({ group, i, places: splitPlaces(group.places) })).filter((x) => x.places.length > 0);
}

/** 対応エリア: 市区町村などの地名を、まとまりごとに並べる(タグ・階層・一覧) */
export const area = defineSection<"area", AreaProps>({
  type: "area",
  label: "対応エリア",
  description: "対応している地域を、地名のまとまりごとに並べる",
  variants: [
    { id: "tags", label: "タグ" },
    { id: "tiers", label: "階層のカード" },
    { id: "list", label: "一覧" },
  ],
  // 例の地名は「◯◯」で伏せてある(そのまま公開されても、本当の対応地域と誤解されないように)。同じ名前は 1 つにまとめられるので、ちがう印にしてある
  defaults: () => ({
    eyebrow: "AREA",
    heading: "対応エリア",
    lead: "◯◯県を中心に、対応しています。",
    footnote: "",
    groups: [
      { label: "主な対応エリア", note: "", places: "◯◯市、◯◯町、◯◯区" },
      { label: "ご相談ください", note: "", places: "◯◯村、◯◯郡" },
    ],
  }),
  normalize: (o, d) => ({
    eyebrow: str(o.eyebrow, AREA_LIMITS.eyebrow, d.eyebrow),
    heading: str(o.heading, AREA_LIMITS.heading, d.heading),
    lead: str(o.lead, AREA_LIMITS.lead, d.lead),
    footnote: str(o.footnote, AREA_LIMITS.footnote),
    groups: Array.isArray(o.groups)
      ? list(o.groups, LP_LIST_MAX.areaGroups, (x) => ({
          label: str(x.label, AREA_LIMITS.label),
          note: str(x.note, AREA_LIMITS.note),
          places: unifyPlaces(str(x.places, AREA_LIMITS.places * 4)),
        }))
      : d.groups,
  }),
  needs: [],
  lists: [{ path: "groups", label: "エリアのまとまり", max: LP_LIST_MAX.areaGroups, create: newAreaGroup }],
  rich: ["lead"],
  factPaths: ["groups.*.places"],
  headerLinkLabel: "対応エリア",
  addGroup: "industry",
  ai: {
    // 地名・まとまりの名前は事実。見出し・要約・注の言い回しだけを対象にする
    text: [
      { path: "heading", label: "見出し" },
      { path: "lead", label: "要約" },
      { path: "footnote", label: "注" },
    ],
    current: (p) => ({ heading: p.heading, lead: p.lead, footnote: p.footnote }),
    note: "地名・エリアのまとまりの名前は、AI は変えません（見出し・要約・注の言い回しだけを書き直します）。",
  },
});
