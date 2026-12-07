import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { FilterMenu, type FilterOption } from "@/components/filter-menu";
import { SearchIcon, TableIcon } from "@/components/icons";
import { Toolbar } from "@/components/page-header";
import { SaleHistoryList } from "@/components/sale-history-list";
import { isGodMode } from "@/lib/auth";
import { listAuditPage, type SaleSnapshot } from "@/lib/data/audit";
import {
  actionLabel,
  actorKind,
  actorLabel,
  AUDIT_ACTOR_KINDS,
  AUDIT_ACTOR_LABELS,
  AUDIT_CATEGORIES,
  AUDIT_CURRENT_CATEGORIES,
  effectiveCategory,
  AUDIT_CATEGORY_LABELS,
  AUDIT_CATEGORY_TONES,
  AUDIT_FIELD_LABELS,
  auditSummary,
  auditTargetHref,
  type AuditActorKind,
  type AuditCategory,
} from "@/lib/domain/audit";
import { PERIOD_LABELS, periodRange, PERIODS, type Period } from "@/lib/domain/sales-history";
import { formatDateJa, isValidDate, jstDate } from "@/lib/domain/time";
import { tagStyle } from "@/lib/labels";

export const metadata: Metadata = { title: "監査ログ" };

const PAGE_SIZE = 100;
const TARGET_LABELS: Record<string, string> = { reservation: "予約", customer: "顧客", inventory: "在庫品目", purchase: "仕入伝票", stocktake: "棚卸し", supplier: "仕入先", promotion: "プロモーション", menu: "メニュー", staff: "スタッフ", message: "連絡" };
const time = (iso: string) => new Date(iso).toLocaleTimeString("ja-JP", { timeZone: "Asia/Tokyo", hour: "2-digit", minute: "2-digit", second: "2-digit" });
const jstDay = (iso: string) => new Date(iso).toLocaleDateString("sv-SE", { timeZone: "Asia/Tokyo" });

/** 監査ログ: すべての操作・ログイン・書き出し・自動処理の記録。オーナー(Godmode)だけが開ける */
export default async function AuditPage({ searchParams }: PageProps<"/admin/audit">) {
  if (!(await isGodMode())) redirect("/admin");
  const sp = await searchParams;
  const str = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : undefined);
  const today = jstDate();

  // 特定の対象の記録だけ(予約の詳細などから「監査ログで見る」)。期間の指定が無ければ全期間
  const targetMatch = /^([a-z]+):(\d+)$/.exec(str("target") ?? "");
  const target = targetMatch ? { type: targetMatch[1], id: Number(targetMatch[2]) } : undefined;
  const custom = isValidDate(str("from")) && isValidDate(str("to")) && str("from")! <= str("to")!;
  const allTime = Boolean(target) && !custom && !str("period");
  const period: Period | null = custom || allTime ? null : PERIODS.includes(str("period") as Period) ? (str("period") as Period) : "today";
  const { from, to } = allTime ? { from: "2000-01-01", to: today } : period ? periodRange(period, today) : { from: str("from")!, to: str("to")! };
  const cats = (str("cat") ?? "").split(",").filter((c): c is AuditCategory => (AUDIT_CATEGORIES as readonly string[]).includes(c));
  const actor = AUDIT_ACTOR_KINDS.includes(str("actor") as AuditActorKind) ? (str("actor") as AuditActorKind) : undefined;
  const q = (str("q") ?? "").trim().slice(0, 100);
  const page = Math.max(1, Number(str("page")) || 1);

  const filter = { categories: cats, from, to, actor, q: q || undefined, target };
  const { rows, total, byCategory } = await listAuditPage(filter, page, PAGE_SIZE);
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const allCount = Object.values(byCategory).reduce((a, n) => a + (n ?? 0), 0);

  const hrefWith = (patch: Record<string, string | undefined>) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries(sp)) if (typeof v === "string" && v && !(k in patch) && k !== "page") p.set(k, v);
    for (const [k, v] of Object.entries(patch)) if (v) p.set(k, v);
    const qs = p.toString();
    return qs ? `/admin/audit?${qs}` : "/admin/audit";
  };
  const toggleCat = (c: AuditCategory) => {
    const next = cats.includes(c) ? cats.filter((x) => x !== c) : [...cats, c];
    return hrefWith({ cat: next.length ? next.join(",") : undefined });
  };
  const actorOptions: FilterOption[] = [
    { label: "すべて", href: hrefWith({ actor: undefined }), active: !actor },
    ...AUDIT_ACTOR_KINDS.map((k) => ({ label: AUDIT_ACTOR_LABELS[k], href: hrefWith({ actor: k }), active: actor === k })),
  ];
  const exportQs = new URLSearchParams({ from, to, ...(cats.length ? { cat: cats.join(",") } : {}), ...(actor ? { actor } : {}), ...(q ? { q } : {}), ...(target ? { target: `${target.type}:${target.id}` } : {}) });
  const rangeLabel = allTime ? "全期間" : from === to ? formatDateJa(from) : `${formatDateJa(from)} 〜 ${formatDateJa(to)}`;

  // 日付ごとに区切る
  const groups: { day: string; items: typeof rows }[] = [];
  for (const r of rows) {
    const day = jstDay(r.createdAt);
    if (groups.at(-1)?.day !== day) groups.push({ day, items: [] });
    groups.at(-1)!.items.push(r);
  }

  return (
    <div className="-mx-4 -my-5 flex min-h-full flex-col lg:-mx-6">
      <div className="space-y-3 px-4 pt-5 lg:px-6">
        <Toolbar
          action={
            <a href={`/api/export/audit?${exportQs}`} className="btn-secondary">
              <TableIcon className="size-3" />
              CSV
            </a>
          }
        >
          <form className="relative w-full sm:w-auto">
            <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-subtle" />
            <input
              name="q"
              defaultValue={q}
              placeholder="操作名・名前・IP など"
              type="search"
              aria-label="監査ログを検索"
              className="h-9 w-full rounded-full bg-secondary pr-3 pl-8 text-foreground shadow-raised outline-none placeholder:text-subtle sm:h-[30px] sm:w-[240px] sm:text-[12px]"
            />
            {Object.entries(sp).map(([k, v]) => (!["q", "page"].includes(k) && typeof v === "string" ? <input key={k} type="hidden" name={k} value={v} /> : null))}
          </form>
          <FilterMenu label="操作した人" options={actorOptions} />
        </Toolbar>

        <p className="text-[12px] leading-relaxed text-subtle">
          すべての操作（追加・変更・削除・送信）、ログイン・ログアウト・失敗、CSV の書き出し、毎朝の自動処理を記録しています。オーナー（Godmode）だけが見られます。記録は消せません。
        </p>

        {target && (
          <p className="flex flex-wrap items-center gap-2 rounded-lg border border-primary bg-accent-soft px-3 py-2 text-[13px]">
            <span>
              {TARGET_LABELS[target.type] ?? target.type} #{target.id} の記録だけを表示しています
            </span>
            <Link href={hrefWith({ target: undefined })} className="ml-auto text-accent hover:underline">
              解除
            </Link>
          </p>
        )}

        {/* 期間 */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-full bg-secondary p-0.5 text-[13px] shadow-raised sm:text-[12px]" role="group" aria-label="期間">
            {PERIODS.map((p) => (
              <Link
                key={p}
                href={hrefWith({ period: p === "today" ? undefined : p, from: undefined, to: undefined })}
                aria-current={period === p ? "page" : undefined}
                className={`flex h-8 items-center rounded-full px-3 transition-colors sm:h-[26px] ${period === p ? "bg-primary text-primary-foreground" : "text-soft hover:text-foreground"}`}
              >
                {PERIOD_LABELS[p]}
              </Link>
            ))}
          </div>
          <form className="flex flex-wrap items-center gap-1.5 text-[12px]">
            {Object.entries(sp).map(([k, v]) => (!["from", "to", "period", "page"].includes(k) && typeof v === "string" ? <input key={k} type="hidden" name={k} value={v} /> : null))}
            <input type="date" name="from" defaultValue={from} className="field h-8 w-[132px] py-0 text-[12px]" aria-label="開始日" required />
            <span className="text-subtle">〜</span>
            <input type="date" name="to" defaultValue={to} className="field h-8 w-[132px] py-0 text-[12px]" aria-label="終了日" required />
            <button className={`h-8 rounded-full px-3 ${custom ? "bg-primary text-primary-foreground" : "btn-ghost"}`}>期間で表示</button>
          </form>
          <span className="text-[12px] text-subtle tabular-nums">{rangeLabel}</span>
        </div>

        {/* カテゴリ(複数選べる) */}
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="カテゴリ">
          <Link
            href={hrefWith({ cat: undefined })}
            aria-pressed={cats.length === 0}
            className={`chip h-8 border px-3 text-[13px] sm:h-7 sm:text-[12px] ${cats.length === 0 ? "border-primary bg-primary text-primary-foreground" : "border-border text-soft hover:bg-hover"}`}
          >
            すべて <span className="ml-1 tabular-nums opacity-80">{allCount}</span>
          </Link>
          {AUDIT_CATEGORIES.filter((c) => (AUDIT_CURRENT_CATEGORIES as readonly string[]).includes(c) || cats.includes(c) || (byCategory[c] ?? 0) > 0).map((c) => {
            const on = cats.includes(c);
            return (
              <Link
                key={c}
                href={toggleCat(c)}
                aria-pressed={on}
                className={`chip h-8 border px-3 text-[13px] transition-opacity sm:h-7 sm:text-[12px] ${on ? "ring-2 ring-[var(--accent)] ring-offset-1 ring-offset-background" : cats.length ? "opacity-60 hover:opacity-100" : ""}`}
                style={tagStyle(AUDIT_CATEGORY_TONES[c])}
              >
                {AUDIT_CATEGORY_LABELS[c]} <span className="ml-1 tabular-nums">{byCategory[c] ?? 0}</span>
              </Link>
            );
          })}
        </div>
      </div>

      {/* 一覧 */}
      <div className="mt-4 flex-1 border-t border-border">
        {rows.length === 0 ? (
          <p className="py-14 text-center text-[13px] text-subtle">条件に合う記録はありません</p>
        ) : (
          groups.map((g) => (
            <section key={g.day}>
              <h2 className="sticky top-0 z-[1] border-b border-border bg-background/95 px-4 py-1.5 text-[12px] font-medium text-soft backdrop-blur lg:px-6">{formatDateJa(g.day)}</h2>
              <ul>
                {g.items.map((r) => {
                  const cat = effectiveCategory(r.action, r.category);
                  const href = auditTargetHref(r.action, r.targetType, r.targetId);
                  const summary = auditSummary(r.details);
                  const failed = r.action === "login.failure" || r.action === "login.locked" || r.action === "login.blocked" || r.action === "sale.void";
                  return (
                    <li key={r.id} className="border-b border-border">
                      <details className="group">
                        <summary className="grid cursor-pointer list-none grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 px-4 py-2.5 text-[13px] transition-colors hover:bg-hover md:grid-cols-[72px_92px_110px_minmax(0,1.3fr)_minmax(0,1.7fr)] md:py-2 lg:px-6 [&::-webkit-details-marker]:hidden">
                          <span className="hidden text-subtle tabular-nums md:block">{time(r.createdAt)}</span>
                          <span className="hidden md:block">
                            <span className="chip border text-[11px]" style={tagStyle(AUDIT_CATEGORY_TONES[cat])}>
                              {AUDIT_CATEGORY_LABELS[cat]}
                            </span>
                          </span>
                          <span className={`hidden truncate text-[12px] md:block ${actorKind(r.actor) === "owner" ? "font-medium" : "text-soft"}`}>{actorLabel(r.actor)}</span>
                          <span className={`min-w-0 truncate font-medium ${failed ? "text-danger" : ""}`}>{actionLabel(r.action)}</span>
                          <span className="text-right text-[12px] text-subtle tabular-nums md:hidden">{time(r.createdAt)}</span>
                          <span className="col-span-2 min-w-0 truncate text-[12px] text-soft md:col-span-1">
                            <span className="md:hidden">
                              {AUDIT_CATEGORY_LABELS[cat]} ・ {actorLabel(r.actor)}
                              {summary && " ・ "}
                            </span>
                            {summary}
                          </span>
                        </summary>
                        <div className="space-y-2 bg-secondary/40 px-4 pt-1 pb-3 text-[12px] lg:px-6">
                          <p className="flex flex-wrap gap-x-3 gap-y-0.5 text-subtle tabular-nums">
                            <span>#{r.id}</span>
                            <span>{new Date(r.createdAt).toLocaleString("ja-JP", { timeZone: "Asia/Tokyo" })}</span>
                            <span>{actorLabel(r.actor)}</span>
                            <span className="font-mono">{r.action}</span>
                            {href ? (
                              <Link href={href} className="text-accent hover:underline">
                                対象を開く（{r.targetType} #{r.targetId}）
                              </Link>
                            ) : (
                              r.targetId != null && (
                                <span>
                                  {r.targetType} #{r.targetId}
                                </span>
                              )
                            )}
                          </p>
                          <AuditDetails action={r.action} details={r.details} id={r.id} createdAt={r.createdAt} actor={r.actor} />
                        </div>
                      </details>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))
        )}
        {pages > 1 && (
          <nav className="flex items-center justify-center gap-2 py-4 text-[13px]" aria-label="ページ">
            {page > 1 && (
              <Link href={hrefWith({ page: String(page - 1) })} className="btn-ghost">
                前へ
              </Link>
            )}
            <span className="text-subtle tabular-nums">
              {page} / {pages}（{total}件）
            </span>
            {page < pages && (
              <Link href={hrefWith({ page: String(page + 1) })} className="btn-ghost">
                次へ
              </Link>
            )}
          </nav>
        )}
        {pages === 1 && rows.length > 0 && <p className="py-4 text-center text-[12px] text-subtle tabular-nums">{total}件</p>}
      </div>
    </div>
  );
}

/** 詳細: 会計は明細の表示、変更は前後の表、それ以外は項目と値 */
function AuditDetails({ action, details, id, createdAt, actor }: { action: string; details: unknown; id: number; createdAt: string; actor: string }) {
  if (!details || typeof details !== "object") return <p className="text-subtle">詳細はありません</p>;
  const d = details as Record<string, unknown>;
  if (action.startsWith("sale.")) {
    const s = d as { before?: SaleSnapshot; after?: SaleSnapshot; reason?: string; nextStatus?: string };
    return (
      <SaleHistoryList
        entries={[{ id, action, createdAt, before: s.before ?? null, after: s.after ?? null, reason: s.reason ?? null, nextStatus: s.nextStatus ?? null, actor }]}
        withDate
      />
    );
  }
  const { changes: rawChanges, ...rest } = d;
  const changes = rawChanges && typeof rawChanges === "object" ? (rawChanges as Record<string, [unknown, unknown]>) : null;
  return (
    <div className="space-y-2">
      {changes && Object.keys(changes).length > 0 && (
        <table className="w-full max-w-3xl border-collapse overflow-hidden rounded-lg border border-border text-left">
          <thead className="bg-secondary text-subtle">
            <tr>
              <th className="px-2 py-1 font-normal">項目</th>
              <th className="px-2 py-1 font-normal">変更前</th>
              <th className="px-2 py-1 font-normal">変更後</th>
            </tr>
          </thead>
          <tbody>
            {Object.entries(changes).map(([k, v]) => (
              <tr key={k} className="border-t border-border align-top">
                <td className="px-2 py-1 whitespace-nowrap text-soft">{AUDIT_FIELD_LABELS[k] ?? k}</td>
                <td className="px-2 py-1 text-subtle">
                  <Value v={Array.isArray(v) ? v[0] : v} />
                </td>
                <td className="px-2 py-1">
                  <Value v={Array.isArray(v) ? v[1] : v} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {Object.keys(rest).length > 0 && (
        <dl className="grid max-w-3xl grid-cols-[minmax(6rem,auto)_1fr] gap-x-3 gap-y-1">
          {Object.entries(rest).map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="text-soft">{AUDIT_FIELD_LABELS[k] ?? k}</dt>
              <dd className="min-w-0 break-words">
                <Value v={v} />
              </dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}

function Value({ v }: { v: unknown }) {
  if (v == null || v === "") return <span className="text-subtle">—</span>;
  if (typeof v === "boolean") return <>{v ? "はい" : "いいえ"}</>;
  if (typeof v === "object") return <pre className="max-h-48 overflow-auto rounded bg-background p-1.5 font-mono text-[11px] whitespace-pre-wrap">{JSON.stringify(v, null, 2)}</pre>;
  return <span className="whitespace-pre-wrap">{String(v)}</span>;
}
