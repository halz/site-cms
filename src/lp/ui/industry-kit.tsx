// 業種向けセクション(P7a: サービス一覧・注意事項・対応エリア・取引先。P7b の実績・沿革も使う)で共通に使う表示の部品。
// 札(Tag)・頭文字のマーク(Mark)・写真が無いときの面(Face)・開閉(Disclosure)・注(Footnote)・section の枠(IndSection)。
// フックは使わない(サーバーでもブラウザでも描ける。開閉は HTML の details)。見た目の値は ui/lp-industry.css(クラス lp-ind-*)。色・角丸・余白はスタイルのトークン(--lp-*)から決まり、
// 従来方式(スタイル無し)のページでも崩れないよう、トークンが無いときの値を持つ(lp-industry.css)
import type { ReactNode } from "react";
import { initialOf } from "@/lp/core/industry";
import { type LpLook, type LpTextRender, photoAttrs, sectionPad, wrap } from "./section-kit";

/** 札(12px)。important = 「重要」(強調色の地)。角丸はスタイルの札(chip)に従う */
export function Tag({ children, k, important = false }: { children: ReactNode; k: LpLook; important?: boolean }) {
  return (
    <span className={`lp-ind-tag${important ? " lp-ind-tag-imp" : ""}`} {...k.at("chip")}>
      {children}
    </span>
  );
}

/** 頭文字のマーク(48px の面)。読み上げには出さない(名前は別に読まれる)。名前が空なら何も出さない */
export function Mark({ name }: { name: string }) {
  const c = initialOf(name);
  return c ? (
    <span className="lp-ind-mark" aria-hidden>
      {c}
    </span>
  ) : null;
}

/**
 * 写真の枠: 写真があれば写真(4:3)、無ければ頭文字の大きな面(strip = 低い帯 88px。どの項目にも写真が無いとき)。alt = 写真の説明(省略すると空 = 飾り。名前は文字で別に出る)。
 * 編集画面(editing)は、画面の上で写真を差し替える印(photoAttrs)を付ける
 */
export function Face({ src, name, k, strip = false, editing = false, path, label, alt = "" }: { src: string | null; name: string; k: LpLook; strip?: boolean; editing?: boolean; path?: string; label?: string; alt?: string }) {
  const mark = editing && path ? photoAttrs(path, label, src === null) : null;
  return (
    <div className={`lp-ind-face${strip && !src ? " lp-ind-face-strip" : ""}`} {...k.at("img")}>
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element -- お客様がアップロードした画像。サイズが決まっていないので img で出す
        <img src={src} alt={alt} className="size-full object-cover" {...mark} />
      ) : (
        <span className="lp-ind-face-initial" {...(mark ?? { "aria-hidden": true })}>
          {initialOf(name) || "・"}
        </span>
      )}
    </div>
  );
}

/**
 * 開いて読む 1 項目(HTML の details・summary。スクリプトなし)。open = はじめから開く。
 * 編集画面(editing)は、打ちながら読めるよう、閉じない(details にしない。summary の中で文字を打つと開閉が動いてしまうため)
 */
export function Disclosure({ summary, children, open = false, editing = false, attrs }: { summary: ReactNode; children: ReactNode; open?: boolean; editing?: boolean; attrs?: Record<string, unknown> }) {
  if (editing) {
    return (
      <div className="lp-ind-nd" data-open="" {...attrs}>
        <div className="lp-ind-nsum">{summary}</div>
        <div className="lp-ind-nbody">{children}</div>
      </div>
    );
  }
  return (
    <details className="lp-ind-nd" open={open || undefined} {...attrs}>
      <summary className="lp-ind-nsum">
        <span className="lp-ind-nsum-text">{summary}</span>
        <span className="lp-ind-nsum-mark" aria-hidden />
      </summary>
      <div className="lp-ind-nbody">{children}</div>
    </details>
  );
}

/** 注(footnote。空なら公開ページには出ない。編集画面では空でも欄を出す) */
export function Footnote({ sectionId, text, value, k }: { sectionId: string; text: LpTextRender; value: string; k: LpLook }) {
  const node = text({ sectionId, path: "footnote", value, as: "p", className: "lp-ind-foot text-[12px] leading-[1.8] text-(--lp-muted)" });
  return node ? <div className={`lp-ind-footwrap${k.cls("lp-aligned")}`}>{node}</div> : null;
}

/** セクションの枠(余白・帯・見出しと中身の間)。type = 種類(CSS の目印) */
export function IndSection({ type, k, children }: { type: string; k: LpLook; children: ReactNode }) {
  return (
    <section className={`lp-ind lp-ind-${type} ${sectionPad}`} {...k.at("sec")}>
      <div className={`${wrap} flex flex-col gap-10`} {...k.at("stack")}>
        {children}
      </div>
    </section>
  );
}
