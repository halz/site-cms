"use client";

// SNS・動画の「外部の表示」1 つ(YouTube・X・TikTok・Instagram・Facebook・Threads の投稿や動画)。公開ページだけで使う(編集画面は何も読み込まず、view.tsx が目印の枠を出す)。
// 状態: link(リンクだけ。画面に近づく = 200px 手前で読み込みへ)→ consent(押してから表示。設定でオンのときと X)→ loading → ready / failed(8 秒で失敗)。
// 外の通信は「読み込み」の状態に入ってから(consent の種類は、ボタンを押してから)。サーバーの HTML は link か consent の状態で、外の通信は無い。
// 外の通信の行き先は、core/sns.ts が ID から作り直した URL と、固定のスクリプト(SNS_SCRIPT_SRC)だけ。
import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { SNS_EMBED_HEIGHT, SNS_LABEL, SNS_LOAD_TIMEOUT_MS, SNS_ROOT_MARGIN, SNS_SCRIPT_SRC, SNS_TIKTOK_MAX_WIDTH, type SnsEmbed as Embed, snsEmbedHeight, snsEmbedPermalink } from "@/lp/core/sns";

type State = "link" | "consent" | "loading" | "ready" | "failed";

/** 「◯◯の投稿を表示する」の「投稿」の部分 */
const NOUN = { youtube: "動画", tiktok: "動画", x: "投稿", instagram: "投稿", threads: "投稿", facebook: "ページ" } as const;

// ---- 外部のスクリプト(1 つの URL につき 1 回だけ読み込む) ----
const scripts = new Map<string, Promise<void>>();
function loadScript(src: string, again = false): Promise<void> {
  const prev = scripts.get(src);
  if (prev && !again) return prev;
  const p = new Promise<void>((resolve, reject) => {
    const el = document.createElement("script");
    el.src = src;
    el.async = true;
    el.onload = () => resolve();
    el.onerror = () => {
      el.remove();
      if (scripts.get(src) === p) scripts.delete(src);
      reject(new Error("script"));
    };
    document.body.appendChild(el);
  });
  scripts.set(src, p);
  return p;
}

type Win = { twttr?: { widgets?: { load?: (el?: Element) => void } }; instgrm?: { Embeds?: { process?: () => void } }; FB?: { XFBML?: { parse?: (el?: Element) => void } } };

/** 外部のスクリプトに描いてもらう元の要素を作る(ID から作り直した URL だけを使う。HTML 文字列は組み立てない) */
function fill(slot: HTMLElement, e: Embed) {
  const permalink = snsEmbedPermalink(e);
  slot.replaceChildren();
  if (!permalink) return;
  if (e.kind === "facebook") {
    const d = document.createElement("div");
    d.className = "fb-page";
    d.dataset.href = permalink;
    d.dataset.tabs = "timeline";
    d.dataset.width = "500";
    d.dataset.height = String(SNS_EMBED_HEIGHT.facebook);
    d.dataset.smallHeader = "true";
    d.dataset.adaptContainerWidth = "true";
    d.dataset.hideCover = "false";
    d.dataset.showFacepile = "false";
    slot.appendChild(d);
    if (!document.getElementById("fb-root")) {
      const root = document.createElement("div");
      root.id = "fb-root";
      document.body.appendChild(root);
    }
    return;
  }
  const q = document.createElement("blockquote");
  const a = document.createElement("a");
  a.href = permalink;
  q.appendChild(a);
  if (e.kind === "x") {
    q.className = "twitter-tweet";
    q.dataset.dnt = "true";
    q.dataset.conversation = "none";
  } else if (e.kind === "instagram") {
    q.className = "instagram-media";
    q.dataset.instgrmPermalink = permalink;
    q.dataset.instgrmVersion = "14";
  } else if (e.kind === "threads") {
    q.className = "text-post-media";
    q.dataset.textPostPermalink = permalink;
    q.dataset.textPostVersion = "0";
  }
  slot.appendChild(q);
}

/** スクリプトが読み込めたあと、いま置いた要素を描いてもらう */
function process(e: Embed, slot: HTMLElement) {
  const w = window as unknown as Win;
  try {
    if (e.kind === "x") w.twttr?.widgets?.load?.(slot);
    else if (e.kind === "instagram") w.instgrm?.Embeds?.process?.();
    else if (e.kind === "facebook") w.FB?.XFBML?.parse?.(slot);
  } catch {
    /* 描けなかったときは、8 秒の待ちで失敗の表示になる */
  }
}

const SCRIPT_KINDS = ["x", "instagram", "threads", "facebook"] as const;

export function SnsEmbed({ embed, link, title, consent, privacy }: { embed: Embed; link: string; title: string; consent: boolean; privacy?: ReactNode }) {
  const kind = embed.kind;
  const label = SNS_LABEL[kind];
  const [state, setState] = useState<State>(consent ? "consent" : "link");
  const box = useRef<HTMLDivElement>(null);
  const slot = useRef<HTMLDivElement>(null);
  const h = snsEmbedHeight(kind);

  // link → loading: 画面に近づいたとき(200px 手前)。非表示の枠(Threads の狭いカード)は交わらないので、読み込まない
  useEffect(() => {
    if (state !== "link") return;
    const el = box.current;
    if (!el) return;
    if (typeof IntersectionObserver === "undefined") {
      // 古いブラウザ(画面への近づきを調べられない): 読み込みへ進む
      const t = window.setTimeout(() => setState("loading"), 0);
      return () => window.clearTimeout(t);
    }
    const io = new IntersectionObserver(
      (es) => {
        if (es.some((x) => x.isIntersecting)) setState("loading");
      },
      { rootMargin: SNS_ROOT_MARGIN },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [state]);

  // loading: 8 秒で失敗。スクリプトで描く種類は、ここで外部のスクリプトを読む。iframe の種類は、iframe の load で ready になる(下の onLoad)
  useEffect(() => {
    if (state !== "loading") return;
    const timer = window.setTimeout(() => setState("failed"), SNS_LOAD_TIMEOUT_MS);
    let mo: MutationObserver | null = null;
    let alive = true;
    const el = slot.current;
    if (el && (SCRIPT_KINDS as readonly string[]).includes(kind)) {
      fill(el, embed);
      mo = new MutationObserver(() => {
        if (el.querySelector("iframe")) {
          window.clearTimeout(timer);
          setState("ready");
        }
      });
      mo.observe(el, { childList: true, subtree: true });
      const src = SNS_SCRIPT_SRC[kind as (typeof SCRIPT_KINDS)[number]];
      // Threads は後からの描き直しの入口が公開されていないので、2 つ目以降はスクリプトをもう一度読んで描いてもらう
      loadScript(src, kind === "threads" && scripts.has(src))
        .then(() => {
          if (alive) process(embed, el);
        })
        .catch(() => {
          if (alive) setState("failed");
        });
    }
    return () => {
      alive = false;
      window.clearTimeout(timer);
      mo?.disconnect();
    };
  }, [state, kind, embed]);

  const ready = useCallback(() => setState((s) => (s === "loading" ? "ready" : s)), []);

  const style = state === "ready" || state === "failed" || h === null ? undefined : { minHeight: h };
  const iframe = state === "loading" || state === "ready";
  return (
    <div ref={box} className="lp-sns-emb" data-kind={kind} data-state={state} style={style}>
      {iframe && embed.kind === "youtube" && (
        <iframe src={embed.src} title={`YouTube の動画: ${title}`} referrerPolicy="strict-origin-when-cross-origin" allow="encrypted-media; picture-in-picture; fullscreen" allowFullScreen onLoad={ready} />
      )}
      {iframe && embed.kind === "tiktok" && (
        <iframe src={embed.src} title={`TikTok の動画: ${title}`} referrerPolicy="strict-origin-when-cross-origin" allow="fullscreen" allowFullScreen width={SNS_TIKTOK_MAX_WIDTH} height={SNS_EMBED_HEIGHT.tiktok} onLoad={ready} />
      )}
      {(SCRIPT_KINDS as readonly string[]).includes(kind) && <div ref={slot} className="lp-sns-slot" hidden={!iframe} />}
      {state === "link" && (
        <div className="lp-sns-fb">
          <a className="lp-sns-btn" data-quiet="" href={link} target="_blank" rel="noopener noreferrer">
            {label}で見る<span className="lp-sns-sr">（別のタブで開きます）</span>
          </a>
        </div>
      )}
      {state === "consent" && (
        <div className="lp-sns-fb">
          <p>
            {label} の{NOUN[kind]}を表示すると、{label} があなたの閲覧情報を受け取ります。
          </p>
          <button type="button" className="lp-sns-btn" onClick={() => setState("loading")}>
            {label} の{NOUN[kind]}を表示する
          </button>
          {privacy}
        </div>
      )}
      {state === "loading" && (
        <div className="lp-sns-load" role="status">
          {label}を読み込んでいます…
        </div>
      )}
      {state === "failed" && (
        <div className="lp-sns-fb" role="status">
          <p>表示できませんでした。ブラウザの設定やネットワークの状態で、{label}の表示がふさがれている可能性があります。</p>
          <a className="lp-sns-btn" data-quiet="" href={link} target="_blank" rel="noopener noreferrer">
            {label}で見る<span className="lp-sns-sr">（別のタブで開きます）</span>
          </a>
        </div>
      )}
    </div>
  );
}
