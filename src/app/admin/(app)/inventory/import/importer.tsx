"use client";

import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { DownloadIcon, UploadIcon } from "@/components/icons";
import { FormError } from "@/components/page-header";
import { decodeCsvBytes, mapItemRows, mapSupplierRows, parseCsv } from "@/lib/domain/csv-import";
import { ITEM_KIND_LABELS, qty } from "@/lib/domain/inventory";
import { yen } from "@/lib/domain/report";
import { importItemsCsv, importSuppliersCsv, type ImportState } from "../actions";

type Kind = "items" | "suppliers";

export function Importer({ initialType }: { initialType: Kind }) {
  const [type, setType] = useState<Kind>(initialType);
  const [file, setFile] = useState<{ name: string; text: string } | null>(null);
  const [result, setResult] = useState<ImportState>(null);
  const [pending, start] = useTransition();

  const preview = useMemo(() => {
    if (!file) return null;
    const csv = parseCsv(file.text);
    return type === "items" ? { kind: "items" as const, ...mapItemRows(csv) } : { kind: "suppliers" as const, ...mapSupplierRows(csv) };
  }, [file, type]);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-1.5 sm:w-80">
        {(
          [
            ["items", "在庫品目"],
            ["suppliers", "仕入先"],
          ] as const
        ).map(([k, label]) => (
          <label key={k} className="choice">
            <input
              type="radio"
              name="type"
              className="sr-only"
              checked={type === k}
              onChange={() => {
                setType(k);
                setResult(null);
              }}
            />
            {label}
          </label>
        ))}
      </div>

      <div className="card space-y-3">
        <p className="text-[13px] leading-relaxed text-soft">
          {type === "items" ? (
            <>
              1行目に見出し(<b>品名</b>・種別・カテゴリ・仕入先・バーコード・品番・単位・内容量・内容量単位・仕入単価・販売価格・発注点・在庫数・メモ)を入れてください。
              必須は品名だけです。<b>バーコード → 品名</b>の順に既存の品目と照合し、一致すれば更新、なければ新規登録します。
              カテゴリ・仕入先は名前で照合し、無ければ作成します。在庫数を入れた行は、その数に合わせて在庫を調整します。
            </>
          ) : (
            <>
              1行目に見出し(<b>仕入先名</b>・担当者・電話・メール・URL・住所・取引条件・メモ)を入れてください。同じ名前の仕入先は更新します。
            </>
          )}
          Excel で保存した CSV(UTF-8・Shift_JIS どちらでも)を読み込めます。
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <label className="btn-primary cursor-pointer">
            <UploadIcon className="size-3" />
            CSV ファイルを選ぶ
            <input
              type="file"
              accept=".csv,text/csv"
              className="sr-only"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                setResult(null);
                setFile({ name: f.name, text: decodeCsvBytes(await f.arrayBuffer()) });
                e.target.value = "";
              }}
            />
          </label>
          <a href={`/api/export/inventory?type=${type}-template`} className="btn-ghost">
            <DownloadIcon className="size-3" />
            テンプレート
          </a>
          <a href={`/api/export/inventory?type=${type}`} className="btn-ghost">
            <DownloadIcon className="size-3" />
            現在のデータを書き出す
          </a>
          {file && <span className="text-[12px] text-subtle">{file.name}</span>}
        </div>
      </div>

      {result && !result.error && (
        <div className="card flex flex-wrap items-center gap-3 text-[14px]">
          <span>
            取り込みました: 新規 <b className="tabular-nums">{result.created}</b> 件・更新 <b className="tabular-nums">{result.updated}</b> 件
            {result.skipped ? <span className="text-danger">・エラーのため除外 {result.skipped} 件</span> : null}
          </span>
          <Link href={type === "items" ? "/admin/inventory" : "/admin/suppliers"} className="btn-secondary ml-auto">
            一覧を見る
          </Link>
        </div>
      )}
      <FormError message={result?.error} />

      {preview && !result?.created && !result?.updated && (
        <>
          {preview.errors.length > 0 && (
            <div className="card space-y-1 text-[13px]" style={{ borderColor: "var(--tag-red-border)" }}>
              <p className="font-medium text-danger">取り込めない行が {preview.errors.length} 件あります(この行は除外されます)</p>
              <ul className="max-h-40 space-y-0.5 overflow-y-auto text-soft">
                {preview.errors.map((e) => (
                  <li key={e.line}>
                    <span className="tabular-nums">{e.line}行目</span>: {e.message}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div className="flex items-center gap-2">
            <h3 className="section-title mb-0 flex-1">プレビュー({preview.rows.length}件)</h3>
            <button
              type="button"
              className="btn-primary px-5"
              disabled={pending || preview.rows.length === 0}
              onClick={() =>
                start(async () => setResult(await (type === "items" ? importItemsCsv(file!.text) : importSuppliersCsv(file!.text))))
              }
            >
              {pending ? "取り込み中…" : `${preview.rows.length}件を取り込む`}
            </button>
          </div>
          <div className="overflow-x-auto rounded-xl border border-border">
            <table className="w-full min-w-[720px] text-[13px]">
              <thead>
                <tr className="border-b border-border text-left text-[12px] text-subtle">
                  {preview.kind === "items"
                    ? ["行", "品名", "種別", "カテゴリ", "仕入先", "バーコード", "単位", "仕入単価", "在庫数"].map((h) => (
                        <th key={h} className="h-9 px-3 font-normal">{h}</th>
                      ))
                    : ["行", "仕入先名", "担当者", "電話", "メール", "取引条件"].map((h) => (
                        <th key={h} className="h-9 px-3 font-normal">{h}</th>
                      ))}
                </tr>
              </thead>
              <tbody>
                {preview.kind === "items"
                  ? preview.rows.slice(0, 100).map(({ line, value: r }) => (
                      <tr key={line} className="border-b border-border last:border-0">
                        <td className="h-9 px-3 text-subtle tabular-nums">{line}</td>
                        <td className="px-3">{r.name}</td>
                        <td className="px-3 whitespace-nowrap">{ITEM_KIND_LABELS[r.kind]}</td>
                        <td className="px-3">{r.category ?? "—"}</td>
                        <td className="px-3">{r.supplier ?? "—"}</td>
                        <td className="px-3 tabular-nums">{r.barcode ?? "—"}</td>
                        <td className="px-3">
                          {r.unit}
                          {r.contentAmount ? ` (${qty(r.contentAmount)}${r.contentUnit ?? ""})` : ""}
                        </td>
                        <td className="px-3 tabular-nums">{yen(r.cost)}</td>
                        <td className="px-3 tabular-nums">{r.stock == null ? "—" : qty(r.stock)}</td>
                      </tr>
                    ))
                  : preview.rows.slice(0, 100).map(({ line, value: r }) => (
                      <tr key={line} className="border-b border-border last:border-0">
                        <td className="h-9 px-3 text-subtle tabular-nums">{line}</td>
                        <td className="px-3">{r.name}</td>
                        <td className="px-3">{r.contactName ?? "—"}</td>
                        <td className="px-3 tabular-nums">{r.phone ?? "—"}</td>
                        <td className="px-3">{r.email ?? "—"}</td>
                        <td className="px-3">{r.terms ?? "—"}</td>
                      </tr>
                    ))}
              </tbody>
            </table>
            {preview.rows.length > 100 && <p className="p-3 text-center text-[12px] text-subtle">先頭100件を表示しています</p>}
          </div>
        </>
      )}
    </div>
  );
}
