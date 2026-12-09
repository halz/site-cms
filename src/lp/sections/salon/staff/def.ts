import { bool, EYEBROW_MAX, image, list, LP_LIST_MAX, str } from "@/lp/core/kit";
import { defineSection } from "@/lp/core/section-def";
import type { LpSources } from "@/lp/core/sources";

/** スタッフの名前・役職は「設定 → スタッフ」から。LP では写真・紹介文・表示するかだけを持つ */
export type StaffMember = { staffId: number; hidden: boolean; photo: string | null; bio: string };
export type StaffProps = { eyebrow: string; heading: string; lead: string; members: StaffMember[] };

/** スタッフ紹介: お店のスタッフの名前・役職に、写真と紹介文を添えて表示 */
export const staff = defineSection<"staff", StaffProps, "staff">({
  type: "staff",
  label: "スタッフ紹介",
  description: "「設定 → スタッフ」の名前・役職に、写真と紹介文を添えて表示",
  variants: [
    { id: "circle", label: "丸い写真" },
    { id: "cards", label: "大きなカード" },
  ],
  defaults: () => ({ eyebrow: "", heading: "スタッフ紹介", lead: "", members: [] }),
  normalize: (o, d) => {
    const seen = new Set<number>();
    return {
      eyebrow: str(o.eyebrow, EYEBROW_MAX, d.eyebrow),
      heading: str(o.heading, 80, d.heading),
      lead: str(o.lead, 400, d.lead),
      members: list(o.members, LP_LIST_MAX.members, (x) => {
        const id = Number.isInteger(x.staffId) && (x.staffId as number) > 0 ? (x.staffId as number) : null;
        if (id === null || seen.has(id)) return null;
        seen.add(id);
        return { staffId: id, hidden: bool(x.hidden, false), photo: image(x.photo), bio: str(x.bio, 400) };
      }),
    };
  },
  needs: ["staff"],
  rich: ["lead"],
  headerLinkLabel: "スタッフ",
  headerLinkDefault: true,
  ai: {
    text: [
      { path: "heading", label: "見出し" },
      { path: "lead", label: "説明文" },
    ],
    current: (p) => ({ heading: p.heading, lead: p.lead }),
  },
});

/** スタッフ紹介に出すスタッフ(「設定 → スタッフ」の並び順。LP で非表示にした人は除く)と、LP で足した写真・紹介文 */
export function staffForLp(props: StaffProps, staff: LpSources["staff"]): { id: number; name: string; role: string | null; instagram: string | null; photo: string | null; bio: string }[] {
  return staff
    .map((st) => {
      const m = props.members.find((x) => x.staffId === st.id);
      return m?.hidden ? null : { ...st, photo: m?.photo ?? null, bio: m?.bio ?? "" };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);
}

/** スタッフ 1 人分の LP の設定を変える(まだ無ければ作る) */
export function upsertMember(props: StaffProps, staffId: number, patch: Partial<Omit<StaffMember, "staffId">>): StaffMember[] {
  const cur = props.members.find((m) => m.staffId === staffId) ?? { staffId, hidden: false, photo: null, bio: "" };
  const next = { ...cur, ...patch };
  return props.members.some((m) => m.staffId === staffId) ? props.members.map((m) => (m.staffId === staffId ? next : m)) : [...props.members, next];
}
