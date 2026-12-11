// SNS・動画(YouTube・X・TikTok・Instagram・Facebook・Threads の投稿や動画、LINE の友だち追加)。
// カード並び(埋め込み)= 上の帯(文字のタイル・名前・開くリンク)+ 下に外部の表示 / リンクカード(埋め込みなし)= カード全体がリンク / 1 本を大きく = 先頭を大きなカード + 残りは札。
// 外部の表示は ui/sns-embed.tsx(クライアント)が、画面に近づいたとき(確認が要る種類は押したとき)に読む。編集画面は何も読み込まず、同じ大きさの目印の枠を出す。
// 公開ページ: 表示できる項目が無ければ、セクションごと出さない。編集画面: 全部を出し、表示されない項目は薄くして理由を添える。
// 会社のロゴは使わない(文字のタイル)。LINE のボタンは自前(地 #06C755・文字 #161616)。QR は画面が広いとき(CSS)だけ。
import type { ReactNode } from "react";
import { type SnsKind, SNS_LABEL, snsEmbedHeight, snsNeedsConsent, type SnsResolved, resolveSnsItem } from "@/lp/core/sns";
import { SnsEmbed } from "@/lp/ui/sns-embed";
import { EmptyHint, itemAttrs, LEGACY_LOOK, SectionHead, sectionPad, type SectionProps, wrap } from "@/lp/ui/section-kit";

type Ok = Extract<SnsResolved, { ok: true }>;

/** 文字のタイル(会社のロゴは使わない) */
const TILE: Record<SnsKind, string> = { youtube: "YT", x: "X", tiktok: "TT", facebook: "f", threads: "Th", instagram: "IG", line: "LINE" };

function Tile({ kind }: { kind: SnsKind }) {
  return (
    <span className="lp-sns-tile" data-kind={kind} aria-hidden="true">
      {TILE[kind]}
    </span>
  );
}

function Ext() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M7 17 17 7M8 7h9v9" />
    </svg>
  );
}

/** 「この部分は YouTube・X などの外部サービスの表示です」の、サービスの名前の部分 */
function services(kinds: SnsKind[]): string {
  const names = [...new Set(kinds)].map((k) => SNS_LABEL[k]);
  return names.length > 1 ? `${names.slice(0, 3).join("・")} などの外部サービス` : `外部サービス(${names[0]})`;
}

export function Sns({ section: s, data, text, editing = false, look: k = LEGACY_LOOK }: SectionProps<"sns">) {
  const p = s.props;
  const sns = data.sns;
  const all = p.items.map((it) => resolveSnsItem(it, sns, data.contacts));
  const idx = new Map<SnsResolved, number>(all.map((r, i) => [r, i]));
  const oks = all.filter((r): r is Ok => r.ok);
  const bads = all.filter((r) => !r.ok);
  if (!oks.length && !editing) return null;

  const head = <SectionHead sectionId={s.id} text={text} eyebrow={p.eyebrow} autoEyebrow="SNS" heading={p.heading} lead={p.lead} editing={editing} look={k} />;
  const label = "SNS・動画の項目";

  // プライバシーについてのページ(あれば)へのリンク。page:ID のリンクは、公開中のページのときだけリンクになる(それ以外は CSS で隠れる)。編集画面では出さない
  const plink: ReactNode =
    !editing && sns.privacyPageId !== null ? (
      <span className="lp-sns-plink">{text({ sectionId: s.id, path: "privacy", value: `[プライバシーについて](page:${sns.privacyPageId})`, rich: true, as: "span" })}</span>
    ) : null;

  // 見出しが空のとき: 太い字はサービスの名前(YouTube など)。ドメインは、その下に 1 回だけ(sub / host)
  const named = (r: Ok) => r.item.title.trim() !== "";
  const nameOf = (r: Ok, i: number) => text({ sectionId: s.id, path: `items.${i}.title`, value: editing ? r.item.title : named(r) ? r.title : SNS_LABEL[r.kind], as: "span", className: "lp-sns-name" });
  const openLabel = (r: Ok) => `${SNS_LABEL[r.kind]} で開く（別のタブ）`;
  const shape = "overflow-hidden rounded-2xl bg-(--lp-surface)";

  // ---- 部品 ----
  /** リンクの行(アカウントの URL・案 B)。カード全体がリンク */
  const linkRow = (r: Ok, i: number) => {
    const inner = (
      <>
        <Tile kind={r.kind} />
        <span className="lp-sns-hdtext">
          {nameOf(r, i)}
          <span className="lp-sns-host">{r.kind === "line" ? "友だち追加" : r.host}</span>
        </span>
        <span className="lp-sns-go" aria-hidden="true">
          <Ext />
        </span>
        <span className="lp-sns-sr">別のタブで開きます</span>
      </>
    );
    return (
      <li key={i} className={`lp-sns-item ${shape}`} {...k.at("flush")} {...itemAttrs(editing, "items", i, label)}>
        {editing ? (
          <div className="lp-sns-link">{inner}</div>
        ) : (
          <a className="lp-sns-link" href={r.link} target="_blank" rel="noopener noreferrer">
            {inner}
          </a>
        )}
      </li>
    );
  };

  /** 埋め込みのカード(案 A・C の大きなカード)。埋め込めないもの(アカウントの URL)は、リンクの行 */
  const card = (r: Ok, i: number, extra = "") => {
    if (!r.embed && r.kind !== "line") return linkRow(r, i);
    const name = SNS_LABEL[r.kind];
    const h = snsEmbedHeight(r.kind);
    let body: ReactNode;
    if (r.kind === "line") {
      body = (
        <div className="lp-sns-line">
          {editing ? (
            <span className="lp-sns-linebtn">
              <Tile kind="line" />
              LINE で友だち追加
            </span>
          ) : (
            <a className="lp-sns-linebtn" href={r.link} target="_blank" rel="noopener noreferrer">
              <Tile kind="line" />
              LINE で友だち追加<span className="lp-sns-sr">（別のタブで開きます）</span>
            </a>
          )}
          {r.qr && (
            // eslint-disable-next-line @next/next/no-img-element -- このサイトに置いた QR 画像(同じ場所から配る)。広い画面だけ CSS で出す
            <img className="lp-sns-qr" src={r.qr} alt="LINE の友だち追加の QR コード" width={132} height={132} loading="lazy" />
          )}
          {r.qr && <p className="lp-sns-qrcap">スマホで読み取ると、友だち追加できます</p>}
        </div>
      );
    } else if (editing) {
      // 編集画面: 外部は読み込まない。同じ大きさの目印の枠だけ
      body = (
        <div className="lp-sns-emb" data-kind={r.kind} data-state="link" style={h === null ? undefined : { minHeight: h }}>
          <div className="lp-sns-ph" data-kind={r.kind} style={h === null ? undefined : { minHeight: h }}>
            <span>公開ページで表示されます</span>
            {r.kind === "threads" && <span>幅が狭いときはリンクになります</span>}
            <span>{name}</span>
          </div>
        </div>
      );
    } else if (r.embed) {
      body = (
        <>
          <SnsEmbed embed={r.embed} link={r.link} title={r.title} consent={snsNeedsConsent(r.kind, sns)} privacy={plink} />
          {r.kind === "threads" && (
            <div className="lp-sns-narrow">
              <a className="lp-sns-btn" data-quiet="" href={r.link} target="_blank" rel="noopener noreferrer">
                Threads で見る<span className="lp-sns-sr">（別のタブで開きます）</span>
              </a>
            </div>
          )}
        </>
      );
    }
    return (
      <li key={i} className={`lp-sns-item ${extra}`} {...itemAttrs(editing, "items", i, label)}>
        <div className={`lp-sns-card ${shape}`} data-kind={r.kind} {...k.at("flush")}>
          <div className="lp-sns-hd">
            <Tile kind={r.kind} />
            <div className="lp-sns-hdtext">
              {nameOf(r, i)}
              <span className="lp-sns-sub">{r.kind === "line" ? "友だち追加" : named(r) ? name : r.host}</span>
            </div>
            {editing ? (
              <span className="lp-sns-open" aria-hidden="true">
                <Ext />
              </span>
            ) : (
              <a className="lp-sns-open" href={r.link} target="_blank" rel="noopener noreferrer" aria-label={openLabel(r)}>
                <Ext />
              </a>
            )}
          </div>
          <div className="lp-sns-body">{body}</div>
        </div>
      </li>
    );
  };

  /** 札(案 C の、2 本目以降) */
  const chip = (r: Ok, i: number) => {
    const inner = (
      <>
        <Tile kind={r.kind} />
        <span>{r.kind === "line" ? "LINE 友だち追加" : r.title}</span>
        <span className="lp-sns-sr">（別のタブで開きます）</span>
      </>
    );
    return (
      <li key={i} {...itemAttrs(editing, "items", i, label)}>
        {editing ? (
          <span className="lp-sns-chip" {...k.at("chip")}>{inner}</span>
        ) : (
          <a className="lp-sns-chip" href={r.link} target="_blank" rel="noopener noreferrer" {...k.at("chip")}>
            {inner}
          </a>
        )}
      </li>
    );
  };

  const grid = (xs: Ok[], make: (r: Ok, i: number) => ReactNode) => (
    <ul className="lp-sns-grid" data-n={Math.min(xs.length, 6)} {...k.at("gap")}>
      {xs.map((r) => make(r, idx.get(r) ?? 0))}
    </ul>
  );

  let content: ReactNode = null;
  let embedKinds: SnsKind[] = [];
  if (oks.length) {
    if (s.variant === "links") {
      content = grid(oks, linkRow);
    } else if (s.variant === "feature" && oks[0].embed !== null) {
      const first = oks[0];
      const rest = oks.slice(1, 6);
      embedKinds = [first.kind];
      content = (
        <>
          <ul className="lp-sns-grid lp-sns-feature" data-n={1}>
            {card(first, idx.get(first) ?? 0)}
          </ul>
          {rest.length > 0 && <ul className="lp-sns-chips">{rest.map((r) => chip(r, idx.get(r) ?? 0))}</ul>}
        </>
      );
    } else if (s.variant === "feature") {
      // 先頭が埋め込めない(LINE・アカウントの URL)ときは、リンクカードの並び
      content = grid(oks, linkRow);
    } else {
      content = grid(oks, (r, i) => card(r, i));
      embedKinds = oks.filter((r) => r.embed !== null).map((r) => r.kind);
    }
  }
  const privacy = embedKinds.length > 0 && (
    <p className="lp-sns-privacy">
      この部分は {services(embedKinds)}の表示です。表示すると、各サービスがあなたの閲覧情報を受け取ることがあります。{plink}
    </p>
  );

  // 編集画面: 表示されない項目(薄く + 理由)
  const off = editing && bads.length > 0 && (
    <ul className="lp-sns-grid" data-n={Math.min(bads.length, 6)}>
      {bads.map((r) => {
        const i = idx.get(r) ?? 0;
        const kind = r.item.kind;
        return (
          <li key={i} className={`lp-sns-item opacity-60 ${shape}`} {...k.at("flush")} {...itemAttrs(editing, "items", i, label)}>
            <div className="lp-sns-link">
              <Tile kind={kind} />
              <span className="lp-sns-hdtext">
                <span className="lp-sns-name">{r.item.title.trim() || SNS_LABEL[kind]}</span>
                <span className="lp-sns-off" style={{ padding: 0 }}>
                  この項目は表示されません（{r.ok ? "" : r.reason}）
                </span>
              </span>
            </div>
          </li>
        );
      })}
    </ul>
  );

  return (
    <section className={sectionPad} {...k.at("sec")}>
      <div className={`${wrap} flex flex-col gap-10`} {...k.at("stack")}>
        {head}
        {!oks.length && !bads.length && <EmptyHint list="items">SNS はサイドバーの「内容」で追加できます</EmptyHint>}
        {(content || off || privacy) && (
          <div className="lp-sns flex flex-col gap-5">
            {content}
            {off}
            {privacy}
          </div>
        )}
      </div>
    </section>
  );
}
