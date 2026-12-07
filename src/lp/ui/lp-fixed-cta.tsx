// 画面に固定する予約・連絡ボタン(見た目と動きは lp-fixed-cta.css)。スクリプトを使わない(フックなし)ので、サーバーでもブラウザでも同じ部品で描ける。
// LP の外枠(LpRoot)の末尾に、高さ 0 の sticky の枠(bottom: 0)を置き、その中に帯・タブを重ねる。
// position: fixed にしないのは、LpRoot がコンテナクエリの基準(contain: inline-size)で fixed の基準にもなってしまうため(ヘッダーと同じ理由。lp-header.tsx)。
// sticky なので、公開ページ(ページのスクロール)でも編集画面(枠の中のスクロール)でも、画面の下端に止まる。
// スマホ(枠の幅 768px 未満)では、末尾に帯と同じ高さの余白を足し、フッターが隠れないようにする。
// bottom = スマホの下の帯 / side = スマホは下の帯、パソコンは右端の縦のタブ(主なボタン 1 つ)。links は左から重要度の低い順で、最後が主なボタン
import type { LpContactLink, LpFixedCtaMode } from "@/lp/core/doc";
import { ContactIcon } from "./contact-icons";

const ext = (l: LpContactLink) => (l.external ? { target: "_blank", rel: "noopener noreferrer" } : {});

export function LpFixedCta({
  mode,
  links,
  editing,
}: {
  mode: LpFixedCtaMode;
  links: LpContactLink[];
  /** 編集画面: 押すと、固定ボタンの設定を開く(リンクでは移動しない) */
  editing?: { selected: boolean; onEdit: () => void };
}) {
  if (mode === "none" || !links.length) return null;
  const last = links.length - 1;
  const main = links[last];
  return (
    <>
      <div className="lp-fixed-spacer" aria-hidden />
      <div
        className="lp-fixed-wrap"
        data-lp-fixed-cta
        data-mode={mode}
        data-editing={editing ? "" : undefined}
        data-selected={editing?.selected ? "" : undefined}
        onClick={
          editing
            ? (e) => {
                e.stopPropagation();
                editing.onEdit();
              }
            : undefined
        }
      >
        <nav className="lp-fixed-bar" aria-label="ご予約・お問い合わせ">
          {links.map((l, i) => (
            <a key={l.id} href={l.href} {...ext(l)} className="lp-fixed-btn" data-primary={i === last ? "" : undefined} data-lp-btn>
              <ContactIcon kind={l.kind} className="lp-fixed-icon" />
              <span className="lp-fixed-label">{l.label}</span>
            </a>
          ))}
        </nav>
        {mode === "side" && (
          <a href={main.href} {...ext(main)} className="lp-fixed-side" data-lp-btn>
            <span className="lp-fixed-side-text">{main.label}</span>
          </a>
        )}
      </div>
    </>
  );
}
