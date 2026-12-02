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
export function AdminLink({ to }: { to: LpAdminLink }) {
  const { href, label } = lpSite.adminLinks[to];
  return (
    <Link href={href} target="_blank" className="text-foreground underline">
      {label}
    </Link>
  );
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
