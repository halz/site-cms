"use client";

import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { DownloadIcon, UploadIcon } from "@/components/icons";
import { FormError } from "@/components/page-header";
import { decodeCsvBytes, mapCustomerRows, parseCsv } from "@/lib/domain/csv-import";
import { importCustomersCsv, type CustomerImportState } from "../actions";

export function CustomerImporter() {
  const [file, setFile] = useState<{ name: string; text: string } | null>(null);
  const [result, setResult] = useState<CustomerImportState>(null);
  const [pending, start] = useTransition();
  const preview = useMemo(() => (file ? mapCustomerRows(parseCsv(file.text)) : null), [file]);
  const done = result && !result.error;

  return (
    <div className="space-y-4">
      <div className="card space-y-3">
        <p className="text-[13px] leading-relaxed text-soft">
          1行目に見出し(<b>お名前</b>・ふりがな・電話・メール・誕生日・来店のきっかけ・メモ)を入れてください。必須はお名前だけです。
          <b>電話番号 → 名前</b>の順に登録済みのお客様と照合し、同じ方なら空欄だけ補い、いなければ新しく登録します(入力済みの情報は上書きしません)。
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
          <a href="/api/export/customers?type=template" className="btn-ghost">
            <DownloadIcon className="size-3" />
            テンプレート
          </a>
          <a href="/api/export/customers" className="btn-ghost">
            <DownloadIcon className="size-3" />
            現在の顧客を書き出す
          </a>
          {file && <span className="text-[12px] text-subtle">{file.name}</span>}
        </div>
      </div>

      {done && (
        <div className="card flex flex-wrap items-center gap-3 text-[14px]">
          <span>
            取り込みました: 新規 <b className="tabular-nums">{result.created}</b> 人・補完 <b className="tabular-nums">{result.updated}</b> 人
            {result.skipped ? <span className="text-danger">・エラーのため除外 {result.skipped} 行</span> : null}
          </span>
          <Link href="/customers" className="btn-secondary ml-auto">
            顧客一覧を見る
          </Link>
        </div>
      )}
      <FormError message={result?.error} />

      {preview && !done && (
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
            <h3 className="section-title mb-0 flex-1">プレビュー({preview.rows.length}人)</h3>
            <button
              type="button"
              className="btn-primary px-5"
              disabled={pending || preview.rows.length === 0}
              onClick={() => start(async () => setResult(await importCustomersCsv(file!.text)))}
            >
              {pending ? "取り込み中…" : `${preview.rows.length}人を取り込む`}
            </button>
          </div>
          <div className="overflow-x-auto rounded-xl border border-border">
            <table className="w-full min-w-[640px] text-[13px]">
              <thead>
                <tr className="border-b border-border text-left text-[12px] text-subtle">
                  {["行", "お名前", "ふりがな", "電話", "誕生日", "きっかけ", "メモ"].map((h) => (
                    <th key={h} className="h-9 px-3 font-normal">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {preview.rows.slice(0, 100).map(({ line, value: r }) => (
                  <tr key={line} className="border-b border-border last:border-0">
                    <td className="h-9 px-3 text-subtle tabular-nums">{line}</td>
                    <td className="px-3">{r.name}</td>
                    <td className="px-3 text-soft">{r.kana ?? "—"}</td>
                    <td className="px-3 tabular-nums">{r.phone ?? "—"}</td>
                    <td className="px-3 tabular-nums">{r.birthday?.replace(/-/g, "/") ?? "—"}</td>
                    <td className="px-3">{r.source ?? "—"}</td>
                    <td className="max-w-[240px] truncate px-3 text-soft">{r.notes ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {preview.rows.length > 100 && <p className="p-3 text-center text-[12px] text-subtle">先頭100人を表示しています</p>}
          </div>
        </>
      )}
    </div>
  );
}
