import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { availabilityForRange } from "@/lib/data/availability";
import { menusFromParam } from "@/lib/data/book-public";
import { yen } from "@/lib/domain/report";
import { addDays, diffDays, formatDateJa, isValidDate, jstDate, minToHm, weekdayJa } from "@/lib/domain/time";
import { getBookingSettings } from "@/lib/settings";

export const metadata: Metadata = { title: "日時を選ぶ" };

const DAYS = 7;

export default async function SlotPage({ searchParams }: PageProps<"/book/slot">) {
  const sp = await searchParams;
  const [b, menus] = await Promise.all([getBookingSettings(), menusFromParam(sp.m)]);
  if (!b.enabled || !menus.length) redirect("/book");
  const m = menus.map((x) => x.id).join(",");
  const today = jstDate();
  const from = typeof sp.from === "string" && isValidDate(sp.from) && sp.from > today ? sp.from : today;
  const { days } = await availabilityForRange(menus, from, DAYS);

  const picked = typeof sp.d === "string" ? days.find((d) => d.date === sp.d) : undefined;
  const selected = picked ?? days.find((d) => d.starts.length);
  const total = menus.reduce((a, x) => a + x.price, 0);
  const minutes = menus.reduce((a, x) => a + x.durationMin, 0);
  const prev = addDays(from, -DAYS) < today ? today : addDays(from, -DAYS);
  const next = addDays(from, DAYS);
  const hasNext = diffDays(today, next) <= b.horizonDays;
  const href = (p: Record<string, string>) => `/book/slot?${new URLSearchParams({ m, ...p })}`;

  // 時刻を午前・午後に分けて見やすく
  const starts = selected?.starts ?? [];
  const groups = [
    { label: "午前", list: starts.filter((t) => t < 720) },
    { label: "午後", list: starts.filter((t) => t >= 720 && t < 1020) },
    { label: "夕方以降", list: starts.filter((t) => t >= 1020) },
  ].filter((g) => g.list.length);

  return (
    <div className="space-y-5">
      <div>
        <p className="eyebrow mb-2">STEP 2 / 3</p>
        <h1 className="text-[20px] font-semibold tracking-tight">日時を選ぶ</h1>
        <div className="mt-2 flex items-center gap-2 text-[13px] text-soft">
          <span className="min-w-0 flex-1 truncate">{menus.map((x) => x.name).join("・")}</span>
          <span className="shrink-0 tabular-nums">
            {yen(total)} ・ 約{minutes}分
          </span>
          <Link href={`/book?m=${m}`} className="shrink-0 text-accent underline">
            変更
          </Link>
        </div>
      </div>

      <div>
        <div className="mb-2 flex items-center justify-between text-[13px]">
          {from > today ? (
            <Link href={href({ from: prev })} className="btn-ghost">
              ← 前の週
            </Link>
          ) : (
            <span />
          )}
          {hasNext && (
            <Link href={href({ from: next })} className="btn-ghost">
              次の週 →
            </Link>
          )}
        </div>
        <div className="grid grid-cols-7 gap-1">
          {days.map((d) => {
            const on = d.date === selected?.date;
            const n = d.starts.length;
            const wd = weekdayJa(d.date);
            return (
              <Link
                key={d.date}
                href={href({ from, d: d.date })}
                aria-current={on ? "date" : undefined}
                aria-disabled={!n}
                className={`flex flex-col items-center gap-1 rounded-xl border py-2 text-center transition-colors ${
                  on ? "border-primary bg-accent-soft" : "border-border bg-card"
                } ${n ? "hover:bg-hover" : "pointer-events-none opacity-45"}`}
              >
                <span className={`text-[11px] ${wd === "日" ? "text-danger" : wd === "土" ? "text-accent" : "text-subtle"}`}>{wd}</span>
                <span className="text-[16px] leading-none font-medium tabular-nums">{Number(d.date.slice(8))}</span>
                <span className={`text-[12px] leading-none ${n ? "text-accent" : "text-subtle"}`}>{n ? (n >= 4 ? "◎" : "○") : "×"}</span>
              </Link>
            );
          })}
        </div>
        <p className="mt-2 text-[11px] text-subtle">◎ 空きあり ○ 残りわずか × 空きなし・定休日</p>
      </div>

      {selected ? (
        <section className="space-y-3">
          <h2 className="text-[15px] font-medium">{formatDateJa(selected.date)} の空き時間</h2>
          {groups.length ? (
            groups.map((g) => (
              <div key={g.label}>
                <p className="mb-1.5 text-[12px] text-subtle">{g.label}</p>
                <div className="grid grid-cols-4 gap-1.5">
                  {g.list.map((t) => (
                    <Link
                      key={t}
                      href={`/book/form?${new URLSearchParams({ m, d: selected.date, t: String(t) })}`}
                      className="rounded-lg border border-line-strong bg-card py-2.5 text-center text-[15px] font-medium tabular-nums transition-colors hover:border-primary hover:bg-accent-soft"
                    >
                      {minToHm(t)}
                    </Link>
                  ))}
                </div>
              </div>
            ))
          ) : (
            <p className="card text-center text-[14px] text-soft">この日は空きがありません。別の日を選んでください</p>
          )}
        </section>
      ) : (
        <p className="card text-center text-[14px] leading-relaxed text-soft">
          この週は空きがありません。{hasNext ? "「次の週」をご覧ください。" : "お電話でお問い合わせください。"}
        </p>
      )}
    </div>
  );
}
