import type { Metadata } from "next";
import { connection } from "next/server";
import { PageHeader } from "@/components/page-header";
import { Tag } from "@/components/ui";
import { listStaff, staffLanesEnabled } from "@/lib/data/staff";
import { moveStaff, toggleStaff } from "./actions";
import { StaffForm } from "./staff-form";

export const metadata: Metadata = { title: "スタッフ" };

/** スタッフ(施術者)の登録。2 人以上になると予約に担当を選べ、タイムラインが担当ごとのレーンになる */
export default async function StaffPage() {
  await connection();
  const list = await listStaff(false);
  const active = list.filter((s) => s.active);
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <PageHeader title="スタッフ" back="/admin/settings" />
      <p className="text-[13px] leading-relaxed text-soft">
        施術者を登録します。<b>有効なスタッフが 2 人以上</b>になると、予約の登録・変更で担当を選べるようになり、タイムラインが担当ごとのレーンに分かれます。
        1 人のときは今までどおり 1 つのタイムラインです（担当は表示されません）。
      </p>
      <p className="text-[13px]">
        現在: {active.length === 0 ? <Tag>未登録（1 人運用）</Tag> : staffLanesEnabled(active) ? <Tag tone="green">{active.length} 人 ・ 担当ごとのレーン表示</Tag> : <Tag>1 人 ・ レーン分けなし</Tag>}
      </p>
      <ul className="space-y-2">
        {list.map((s, i) => (
          <li key={s.id} className={`card space-y-2 ${s.active ? "" : "opacity-60"}`}>
            <div className="flex items-center gap-2">
              <span className="text-[14px] font-medium">{s.name}</span>
              {s.role && <span className="text-[12px] text-subtle">{s.role}</span>}
              {!s.active && <Tag>停止中</Tag>}
              <span className="ml-auto flex items-center gap-1">
                <form action={moveStaff.bind(null, s.id, -1 as const)}>
                  <button className="btn-icon-ghost" aria-label="上へ" disabled={i === 0}>↑</button>
                </form>
                <form action={moveStaff.bind(null, s.id, 1 as const)}>
                  <button className="btn-icon-ghost" aria-label="下へ" disabled={i === list.length - 1}>↓</button>
                </form>
                <form action={toggleStaff.bind(null, s.id, !s.active)}>
                  <button className="btn-ghost">{s.active ? "停止する" : "再開する"}</button>
                </form>
              </span>
            </div>
            <StaffForm s={s} />
          </li>
        ))}
      </ul>
      <h2 className="section-title pt-2">スタッフを追加</h2>
      <div className="card">
        <StaffForm nextSortOrder={list.length} />
      </div>
    </div>
  );
}
