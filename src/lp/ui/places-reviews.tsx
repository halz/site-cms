"use client";

// Google の口コミの Places API の道(「Google の口コミ」と、引用を選んだ「お客様の声」)。公開ページだけで使う。
// サーバーの HTML には口コミを入れない: 画面に近づいたとき(200px 手前)に /site-data/reviews を 1 回呼んで描く。失敗・なし・上限のときは、リンクだけ。
// 表示の決まり(Google): 投稿者の画像・名前・リンク、もとの口コミへのリンク、「Google Maps」の表示、並びの説明
import { type ReactNode, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { LP_REVIEWS_PATH } from "@/lp/core/routing";
import type { LpPlaceReview, LpPlaceReviews } from "@/lp/core/sources";

// 同じページにセクションが 2 つあっても呼ぶのは 1 回。画面からセクションがなくなったら捨てる
// "empty" = 呼べたが、本文のある口コミが 0 件(上限・失敗の null と分ける。引用の「お客様の声」はセクションごと隠れる = voices/view.tsx)
type Answer = LpPlaceReviews | "empty" | null;
let request: Promise<Answer> | null = null;
let mounted = 0;
const load = () =>
  (request ??= fetch(LP_REVIEWS_PATH, { cache: "no-store" })
    .then((r) => (r.ok ? r.json() : null))
    .then((j: { reviews?: LpPlaceReviews | null; empty?: boolean } | null): Answer => (j?.empty ? "empty" : (j?.reviews ?? null)))
    .catch(() => null));

/** 画面の動きが 150ms 止まるまで待つ(長くても 2 秒)。ヘッダーのリンクなどで移動している途中には、中身を入れ替えない */
const still = () =>
  new Promise<void>((ok) => {
    let quiet = window.setTimeout(done, 150);
    const max = window.setTimeout(done, 2000);
    function moved() {
      window.clearTimeout(quiet);
      quiet = window.setTimeout(done, 150);
    }
    function done() {
      window.clearTimeout(quiet);
      window.clearTimeout(max);
      window.removeEventListener("scroll", moved);
      ok();
    }
    window.addEventListener("scroll", moved, { passive: true });
  });

const linkClass = "inline-flex min-h-11 items-center underline decoration-(--lp-line) underline-offset-4";
const out = { target: "_blank", rel: "noopener noreferrer" } as const;

function Stars({ n }: { n: number }) {
  return (
    <span className="tracking-[0.12em]" role="img" aria-label={`星 ${n} つ（5 段階）`}>
      <span className="text-[#e8a317]">{"★".repeat(n)}</span>
      <span className="text-(--lp-line)">{"★".repeat(Math.max(0, 5 - n))}</span>
    </span>
  );
}

function Avatar({ src, name }: { src: string | null; name: string }) {
  const [broken, setBroken] = useState(false);
  if (!src || broken)
    return (
      <span aria-hidden className="flex size-10 shrink-0 items-center justify-center rounded-full border border-(--lp-line) text-[14px] text-(--lp-muted)">
        {Array.from(name)[0]}
      </span>
    );
  // Google の URL をそのまま出す(こちらで写さない・保存しない)
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt={`${name}さんのプロフィール画像`} width={40} height={40} loading="lazy" referrerPolicy="no-referrer" onError={() => setBroken(true)} className="size-10 shrink-0 rounded-full object-cover" />;
}

/** 見た目(スタイル)の目印と書体のクラス。サーバー側の view が、ほかの口コミのカードと同じものを渡す */
type Attrs = Record<string, unknown>;
type TextClass = { body: string; time: string; number: string };

function Card({ r, attrs, textClass, bg }: { r: LpPlaceReview; attrs: Attrs; textClass: TextClass; bg: string }) {
  return (
    <article className={`flex h-full min-w-0 flex-col gap-2 rounded-2xl ${bg} p-6`} {...attrs}>
      <div className="flex min-w-0 items-center gap-3">
        <Avatar src={r.photo} name={r.author} />
        {r.profile ? (
          <a href={r.profile} {...out} className={`${linkClass} min-w-0 text-[14px] font-semibold break-all`}>
            {r.author}
          </a>
        ) : (
          <span className="min-w-0 text-[14px] font-semibold break-all">{r.author}</span>
        )}
      </div>
      <p className="flex flex-wrap items-center gap-x-3 text-[13px]">
        <Stars n={r.stars} />
        <span className={`text-[12px] text-(--lp-muted)${textClass.time}`}>{r.time}</span>
      </p>
      <p className={`line-clamp-[8] text-[14px] leading-[1.9] break-words whitespace-pre-line${textClass.body}`}>{r.text}</p>
      {r.translated && <p className="text-[12px] text-(--lp-muted)">Google による翻訳</p>}
      <p className="mt-auto flex flex-wrap items-center justify-between gap-x-3 text-[12px] text-(--lp-muted)">
        {r.url && (
          <a href={r.url} {...out} className={linkClass}>
            Google マップで見る
          </a>
        )}
        {r.flag && (
          <a href={r.flag} {...out} className={`${linkClass} ml-auto text-[11px]`}>
            報告する
          </a>
        )}
      </p>
    </article>
  );
}

type Props = { count: number; showSummary: boolean; wrapClass: string; listClass: string; listAttrs: Attrs; itemClass: string; cardAttrs: Attrs; textClass: TextClass; url: string | null; linkLabel: ReactNode; /** カードの地の色(省略 = 面の色) */ cardBg?: string };

export function PlacesReviews({ count, showSummary, wrapClass, listClass, listAttrs, itemClass, cardAttrs, textClass, url, linkLabel, cardBg = "bg-(--lp-surface)" }: Props) {
  const [data, setData] = useState<Answer | "loading">("loading");
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    mounted++;
    let alive = true;
    const go = () =>
      void load().then(async (d) => {
        await still();
        const e = box.current;
        if (!alive || !e) return;
        // Safari 系は、中身の高さが変わるとき画面の位置を保たないので、自分で戻す。戻すのは、箱を読み終えた人に、箱の高さが変わった分だけ。
        // その場で描く(flushSync)ので、利用者の動きは混ざらない。行き先はページの終わりまで。ブラウザが保っていれば、もう合っていて何もしない
        const sec = e.closest("section") ?? e;
        const before = [e.getBoundingClientRect(), sec.getBoundingClientRect()];
        const y = window.scrollY;
        flushSync(() => setData(d));
        // 0 件の引用はセクションごと隠れるので、そのときはセクションの高さで測る
        const [m, a] = sec.getClientRects().length ? [e, before[0]] : [sec, before[1]];
        const grown = m.getBoundingClientRect().height - a.height;
        const passed = a.top < 0 && a.bottom <= window.innerHeight;
        const to = Math.max(0, Math.min(y + (passed ? grown : 0), document.documentElement.scrollHeight - window.innerHeight));
        if (Math.abs(window.scrollY - to) > 1) window.scrollTo({ top: to, behavior: "instant" });
      });
    const el = box.current;
    let io: IntersectionObserver | null = null;
    let timer = 0;
    if (el && typeof IntersectionObserver !== "undefined") {
      io = new IntersectionObserver(
        (es) => {
          if (es.some((x) => x.isIntersecting)) {
            io?.disconnect();
            go();
          }
        },
        { rootMargin: "200px 0px" },
      );
      io.observe(el);
    } else timer = window.setTimeout(go, 0);
    return () => {
      alive = false;
      io?.disconnect();
      window.clearTimeout(timer);
      if (--mounted === 0) request = null;
    };
  }, []);

  const d = typeof data === "string" ? null : data;
  const items = d?.items.slice(0, count) ?? [];
  const list = (n: number, child: (i: number) => ReactNode) => (
    <ul className={listClass} {...listAttrs}>
      {Array.from({ length: n }, (_, i) => (
        <li key={i} className={itemClass}>
          {child(i)}
        </li>
      ))}
    </ul>
  );
  const href = d?.url ?? url;
  // 読み込み中は、平均の行と下の表示を見えない形で置いて、出たあとの高さを先に取る(下の内容が大きく動かないように)
  const loading = data === "loading";
  const average = loading ? 5 : d?.average;
  const total = loading ? 100 : d?.total;
  return (
    <div ref={box} className="flex flex-col gap-6" data-lp-places={data === "loading" || data === "empty" ? data : items.length ? "ready" : "none"}>
      {showSummary && average != null && (
        <p className={`flex flex-wrap items-center justify-center gap-2 text-[15px] ${wrapClass}${loading ? " invisible" : ""}`}>
          <Stars n={Math.round(average)} />
          <span className={`font-semibold tabular-nums${textClass.number}`}>{average.toFixed(1)}</span>
          {total != null && <span className="text-(--lp-muted)">（Google の口コミ {total.toLocaleString()} 件）</span>}
        </p>
      )}
      {data === "loading" && (
        <>
          <p role="status" className="sr-only">
            口コミを読み込んでいます
          </p>
          <div aria-hidden>{/* 本文 8 行のカードの高さ */}
            {list(count, () => <div className={`h-97 rounded-2xl ${cardBg}`} {...cardAttrs} />)}</div>
        </>
      )}
      {items.length > 0 && list(items.length, (i) => <Card r={items[i]} attrs={cardAttrs} textClass={textClass} bg={cardBg} />)}
      <div className={`flex flex-col items-center gap-2 text-center ${wrapClass}`}>
        {href && (
          <a href={href} {...out} className={`${linkClass} text-[14px] font-semibold text-(--lp-accent)`}>
            {linkLabel}
          </a>
        )}
        {(loading || items.length > 0) && (
          <div className={`flex flex-col items-center gap-2${loading ? " invisible" : ""}`}>
            {/* Google の決まり: 訳さない・折り返さない・12〜16px・#5E5E5E。配色の地はどれも明るいので地の色の上で読める。
                カードを透かした背景・写真の上だけは、白い地を敷く */}
            <span translate="no" data-lp-google-maps className="rounded px-2 py-1 text-[14px] leading-none font-normal tracking-normal whitespace-nowrap text-[#5e5e5e] normal-case not-italic in-data-lp-card-clear:bg-white [[data-lp-backdrop=photo]>section:first-of-type_&]:bg-white [[data-lp-backdrop=photo]>[data-lp-card=first]_&]:bg-white" style={{ fontFamily: "Roboto, sans-serif" }}>
              Google Maps
            </span>
            <p className="text-[12px] text-(--lp-muted)">本文のある口コミを、Google の関連度順に表示しています</p>
            <p className="text-[12px] text-(--lp-muted)">口コミは、Google が確認したものではありません</p>
          </div>
        )}
      </div>
    </div>
  );
}
