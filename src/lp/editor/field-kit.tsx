"use client";

// セクションの編集フォーム(src/lp/sections/<パック>/<種類>/fields.tsx)が共通で使うもの
import Link from "next/link";
import { type LpData, type LpDoc, type LpSectionOf, type LpSectionType, sectionDef } from "@/lp/core/doc";
import type { LpAdminLink } from "@/lp/core/sources";
import { lpSite } from "@/lp/host/site";
import type { EditorOps } from "./sidebar";

/** 編集フォームに渡すもの */
export type FieldsProps<T extends LpSectionType> = {
  section: LpSectionOf<T>;
  doc: LpDoc;
  data: LpData;
  ops: EditorOps;
  pageId: number;
  /** 内容の 1 か所を変える。文字の入力は、続けて打った分を「元に戻す」1 回にまとめる(typing = true)。切り替え・選択は毎回 1 回(false) */
  set: (path: string, v: unknown, typing?: boolean) => void;
};

/** お店のデータを直す場所(管理画面)へのリンク。行き先と名前は、載っているアプリが決める(src/lp/host/site.ts) */
export function AdminLink({ to, data }: { to: LpAdminLink; data?: Pick<LpData, "managedBy"> }) {
  // MyCRM から取り込んでいるデータは、このアプリには直す画面が無い(MyCRM で直す)。リンクではなく名前だけを出す
  if (data?.managedBy === "mycrm" && (to === "menus" || to === "staff" || to === "promotions")) return <span className="font-medium">MyCRM</span>;
  const { href, label } = lpSite.adminLinks[to];
  return (
    <Link href={href} target="_blank" className="text-foreground underline">
      {label}
    </Link>
  );
}

/** MyCRM から取り込んでいるデータの「直す場所」の案内(取り込んでいないときは何も出さない) */
export function MycrmFixNote({ data }: { data: Pick<LpData, "managedBy"> }) {
  if (data.managedBy !== "mycrm") return null;
  return <p className="text-[12px] leading-relaxed text-soft">内容を直すときは MyCRM で直してください。取り込み直したあと(最大 10 分ほど)に、この LP にも反映されます。</p>;
}

/** そのセクションが使うデータの状態(Instagram・Google の接続など)。セクションの追加・内容の欄に出す。状態を持たない種類では何も出さない */
export function SectionStatus({ type, data, compact = false }: { type: LpSectionType; data: LpData; compact?: boolean }) {
  const st = sectionDef(type).status?.(data);
  if (!st) return null;
  return (
    <p className={`flex items-start gap-1.5 text-[12px] leading-relaxed ${st.ok ? "text-success" : "text-warning"} ${compact ? "mt-0.5" : ""}`}>
      <span aria-hidden>{st.ok ? "●" : "○"}</span>
      <span>
        {st.text}
        {!st.ok && st.fix && (
          <>
            {" "}
            <AdminLink to={st.fix} />
          </>
        )}
      </span>
    </p>
  );
}
