import { isGodMode } from "@/lib/auth";
import { audit, listAuditForExport } from "@/lib/data/audit";
import { AUDIT_ACTOR_KINDS, AUDIT_CATEGORIES, type AuditActorKind, type AuditCategory, auditCsv } from "@/lib/domain/audit";
import { csvResponse } from "@/lib/domain/export-range";
import { isValidDate } from "@/lib/domain/time";

/** 監査ログの CSV(画面の絞り込みのまま)。オーナー(Godmode)だけ */
export async function GET(request: Request) {
  if (!(await isGodMode())) return new Response("この操作はオーナー（Godmode）だけができます", { status: 403 });
  const sp = new URL(request.url).searchParams;
  const from = sp.get("from") ?? "";
  const to = sp.get("to") ?? "";
  if (!isValidDate(from) || !isValidDate(to) || from > to) return new Response("from / to=YYYY-MM-DD を指定してください", { status: 400 });
  const categories = (sp.get("cat") ?? "").split(",").filter((c): c is AuditCategory => (AUDIT_CATEGORIES as readonly string[]).includes(c));
  const actor = AUDIT_ACTOR_KINDS.includes(sp.get("actor") as AuditActorKind) ? (sp.get("actor") as AuditActorKind) : undefined;
  const q = (sp.get("q") ?? "").trim().slice(0, 100) || undefined;
  const tm = /^([a-z]+):(\d+)$/.exec(sp.get("target") ?? "");
  const target = tm ? { type: tm[1], id: Number(tm[2]) } : undefined;
  const rows = await listAuditForExport({ categories, from, to, actor, q, target });
  await audit("export.audit", { targetType: "export", details: { from, to, categories, actor: actor ?? null, q: q ?? null, rows: rows.length } });
  return csvResponse(auditCsv(rows), `audit-${from}_${to}.csv`);
}
