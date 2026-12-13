"use client";

import { type RefObject, useState, useTransition } from "react";
import { FormError } from "@/lp/host/ui";
import { FOCUS_RING, Modal } from "./modal";
import { saveGbpCheck } from "./seo-gbp-actions";

/** Google ビジネスプロフィールを開く先(固定。押したときだけ別のタブで開く) */
export const GBP_URL = "https://business.google.com/";

/**
 * 「Google ビジネスプロフィールと同じ表記か」の確認のダイアログ(詳細のカードと編集画面のパネルで共通)。
 * 店名・住所・電話を並べて見せ、同じか・違うか・使っていないかを選んでもらう。記録は公開できる人だけ(それ以外は選べず、理由を 1 行で出す)
 */
export function SeoGbpDialog({
  shop,
  canSave,
  shopHref,
  onNavigate,
  onClose,
  onSaved,
  returnFocusRef,
}: {
  shop: { name: string; address: string; phone: string };
  canSave: boolean;
  /** 「違うので店舗情報を直す」の行き先 */
  shopHref: string;
  /** 行く前にすること(編集画面では、下書きを保存してから移る)。無ければ普通のリンク */
  onNavigate?: (href: string) => void | Promise<void>;
  onClose: () => void;
  onSaved: () => void;
  returnFocusRef?: RefObject<HTMLElement | null>;
}) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const save = (kind: "same" | "none") =>
    start(async () => {
      setError(null);
      const r = await saveGbpCheck(kind).catch(() => ({ error: "保存できませんでした。通信の状態を確かめてください" }));
      if ("error" in r) setError(r.error);
      else onSaved();
    });
  const rows: [string, string][] = [
    ["店名", shop.name],
    ["住所", shop.address],
    ["電話", shop.phone],
  ];
  const btn = `h-11! px-5! text-[14px]! ${FOCUS_RING}`;
  return (
    <Modal label="Google ビジネスプロフィールと同じ表記か確かめる" onClose={onClose} returnFocusRef={returnFocusRef} className="max-md:mb-0 max-md:w-full max-md:rounded-t-2xl md:w-[520px] md:rounded-2xl">
      <div className="flex max-h-[90dvh] flex-col gap-3 overflow-y-auto p-5" data-seo-gbp-dialog>
        <h2 className="text-[18px] leading-snug font-semibold">Google ビジネスプロフィールと同じ表記か</h2>
        <p className="text-[13px] leading-relaxed text-soft">このサイトに登録している、お店の情報です。Google ビジネスプロフィールの表記と同じか見比べてください(「ビル名の有無」「ハイフンの付け方」などの違いが出やすい所です)。</p>
        <dl className="list divide-y divide-border text-[13px]">
          {rows.map(([k, v]) => (
            <div key={k} className="flex min-h-11 items-baseline gap-3 px-3 py-2">
              <dt className="w-10 shrink-0 text-soft">{k}</dt>
              <dd className="min-w-0 font-medium [overflow-wrap:anywhere]">{v || "（未設定）"}</dd>
            </div>
          ))}
        </dl>
        <a href={GBP_URL} target="_blank" rel="noopener noreferrer" className={`btn-secondary ${btn} justify-center`}>
          Google ビジネスプロフィールを開く（別のタブ）
        </a>
        <div className="flex flex-col gap-2 pt-1">
          <a
            href={shopHref}
            data-autofocus
            className={`btn-secondary ${btn} justify-center`}
            onClick={(e) => {
              if (!onNavigate) return;
              e.preventDefault();
              void onNavigate(shopHref);
            }}
          >
            違うので店舗情報を直す
          </a>
          <button type="button" className={`btn-secondary ${btn}`} disabled={!canSave || pending} onClick={() => save("same")}>
            同じです
          </button>
          <button type="button" className={`btn-secondary ${btn}`} disabled={!canSave || pending} onClick={() => save("none")}>
            ビジネスプロフィールを使っていません
          </button>
        </div>
        {!canSave && <p className="text-[12px] leading-relaxed text-soft">確かめた記録は、ページを公開できる人だけが残せます(設定 → 権限)。</p>}
        <FormError message={error ?? undefined} />
        <div className="flex justify-end">
          <button type="button" className={`btn-ghost ${btn}`} onClick={onClose}>
            閉じる
          </button>
        </div>
      </div>
    </Modal>
  );
}
