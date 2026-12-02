// Instagram 連携・Google 連携の設定画面で共通に使う部品(サーバーで描く)
import { cookies } from "next/headers";
import { Tag } from "@/components/ui";
import { maskSecret, type ResolvedSocialApps, SOCIAL_APP_FIELDS, SPECIAL_HOURS_DAYS, type SocialAppKey } from "@/lib/domain/social";
import { formatDateJa } from "@/lib/domain/time";
import { googleBookingState, googleHoursPreview } from "@/lib/social/google-sync";
import { SOCIAL_FLASH_COOKIE } from "@/lib/social/urls";
import { pushBookingLink, pushHoursToGoogle, setAutoSync } from "./actions";
import { ActionButton, type AppFieldView } from "./social-forms";

export const dt = (iso: string | null) => (iso ? new Date(iso).toLocaleString("ja-JP", { timeZone: "Asia/Tokyo", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" }) : "—");

export type Approval = "none" | "key" | "review";
const APPROVAL: Record<Approval, { label: string; tone: "green" | "blue" | "orange" }> = {
  none: { label: "申請・審査なし（準備も不要）", tone: "green" },
  key: { label: "申請・審査なし（提供側の API キーだけ）", tone: "blue" },
  review: { label: "提供側の申請・審査が必要", tone: "orange" },
};

/**
 * 連携 1 つ分のカード。上に「連携内容」(できること・やりとりする情報・必要な準備)を出し、下に設定を置く
 */
export function IntegrationCard({
  title,
  approval,
  can,
  data,
  prep,
  status,
  id,
  children,
}: {
  title: string;
  /** ページ内リンクの行き先 */
  id?: string;
  approval: Approval;
  can: string[];
  data: string[];
  prep: string[];
  status?: React.ReactNode;
  children?: React.ReactNode;
}) {
  const a = APPROVAL[approval];
  return (
    <section className="card scroll-mt-4 space-y-4" aria-label={title} id={id}>
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-[15px] font-semibold">{title}</h3>
        <Tag tone={a.tone}>{a.label}</Tag>
        {status && <span className="ml-auto text-[12px]">{status}</span>}
      </div>
      <dl className="grid gap-3 rounded-lg bg-hover p-3 text-[12px] leading-relaxed sm:grid-cols-3">
        <Detail label="できること" items={can} />
        <Detail label="やりとりする情報" items={data} />
        <Detail label="必要な準備" items={prep} />
      </dl>
      {children}
    </section>
  );
}

function Detail({ label, items }: { label: string; items: string[] }) {
  return (
    <div>
      <dt className="mb-1 font-medium text-soft">{label}</dt>
      <dd>
        <ul className="list-disc space-y-0.5 pl-4">
          {items.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
      </dd>
    </div>
  );
}

/** 提供側の設定の欄(秘密の値は伏せ字で、出どころ = 画面・環境変数も出す) */
export function appFields(apps: ResolvedSocialApps, keys: { key: SocialAppKey; placeholder: string; hint?: string }[]): AppFieldView[] {
  return keys.map(({ key, placeholder, hint }) => {
    const f = SOCIAL_APP_FIELDS[key];
    const v = apps[key];
    return { key, label: f.label, secret: f.secret, shown: v.source === "screen" ? (f.secret ? maskSecret(v.value) : v.value) : null, source: v.source, placeholder, hint };
  });
}

export function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-baseline gap-3">
      <span className="w-24 shrink-0 text-soft">{label}</span>
      <span className="min-w-0">{children}</span>
    </div>
  );
}

const ERRORS: Record<string, string> = {
  forbidden: "接続を変更する権限がありません（LP を公開できる人だけ）",
  not_configured: "提供側の設定がまだのため、接続できません",
  state: "ログインの確認ができませんでした。もう一度「接続」からやり直してください",
  denied: "ログイン画面で許可されなかったため、接続しませんでした",
  failed: "接続に失敗しました",
};

/** 接続・解除・失敗のお知らせ(接続の失敗の理由は Cookie で受け取る。URL で任意の文を出させないため) */
export async function ConnectBanners({ sp, name }: { sp: Record<string, string | string[] | undefined>; name: string }) {
  const error = typeof sp.error === "string" ? sp.error : null;
  const flash = error === "failed" ? decodeURIComponent((await cookies()).get(SOCIAL_FLASH_COOKIE)?.value ?? "") : "";
  return (
    <>
      {sp.connected === "1" && (
        <p className="rounded-lg border border-[var(--tag-green-border)] bg-[var(--tag-green-bg)] px-3 py-2.5 text-[13px] text-[var(--tag-green-text)]" role="status">
          {name}を接続しました。
        </p>
      )}
      {sp.disconnected === "1" && (
        <p className="rounded-lg border border-border bg-hover px-3 py-2.5 text-[13px]" role="status">
          {name}の接続を解除しました。
        </p>
      )}
      {error && (
        <p className="rounded-lg border border-[var(--tag-red-border)] bg-[var(--tag-red-bg)] px-3 py-2.5 text-[13px] text-[var(--tag-red-text)]" role="alert">
          {ERRORS[error] ?? "接続できませんでした"}
          {flash && `：${flash}`}
        </p>
      )}
    </>
  );
}

/** 営業時間・臨時休業: Google にいま載っている内容と、この管理画面の比べ */
export async function GoogleHours({ ro, autoSync }: { ro: boolean; autoSync: boolean }) {
  let preview: Awaited<ReturnType<typeof googleHoursPreview>> | null = null;
  let error: string | null = null;
  try {
    preview = await googleHoursPreview();
  } catch (e) {
    error = e instanceof Error ? e.message : "Google の営業時間を読み込めませんでした";
  }
  return (
    <div className="space-y-3 border-t border-border pt-4">
      <p className="text-[13px] font-medium">営業時間・臨時休業</p>
      {error && <p className="text-[13px] text-danger">{error}</p>}
      {preview && (
        <>
          <table className="w-full text-[13px]">
            <thead>
              <tr className="text-left text-[12px] text-soft">
                <th className="py-1 font-normal">曜日</th>
                <th className="py-1 font-normal">Google</th>
                <th className="py-1 font-normal">この管理画面</th>
              </tr>
            </thead>
            <tbody>
              {preview.regular.map((r) => (
                <tr key={r.day} className={r.changed ? "text-warning" : ""}>
                  <td className="py-1">{r.day}</td>
                  <td className="py-1 tabular-nums">{r.google}</td>
                  <td className="py-1 tabular-nums">{r.ours}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="text-[12px] leading-relaxed text-soft">
            臨時休業（予約表で終日「予約不可」にした日。今日から {SPECIAL_HOURS_DAYS} 日先まで）:
            {preview.special.add.length === 0 && preview.special.remove.length === 0 && " 違いはありません"}
            {preview.special.add.length > 0 && <span className="block">Google に休みとして載せる: {preview.special.add.map((d) => formatDateJa(d)).join("、")}</span>}
            {preview.special.remove.length > 0 && <span className="block">Google から外す: {preview.special.remove.map((d) => formatDateJa(d)).join("、")}</span>}
          </div>
          {!ro && (
            <div className="flex flex-wrap items-start gap-3">
              <ActionButton run={pushHoursToGoogle} label={preview.changed ? "Google に反映" : "Google と同じです"} pendingLabel="反映中…" className="btn-primary" disabled={!preview.changed} />
              <ActionButton run={setAutoSync.bind(null, !autoSync)} label={autoSync ? "毎朝の自動反映を止める" : "毎朝自動で反映する"} pendingLabel="保存中…" />
            </div>
          )}
          {autoSync && <p className="text-[12px] text-soft">毎朝、この管理画面の営業時間・臨時休業を Google に反映しています。</p>}
        </>
      )}
    </div>
  );
}

/** Google の「予約」ボタンの行き先 */
export async function GoogleBooking({ ro }: { ro: boolean }) {
  let state: Awaited<ReturnType<typeof googleBookingState>> | null = null;
  let error: string | null = null;
  try {
    state = await googleBookingState();
  } catch (e) {
    error = e instanceof Error ? e.message : "Google の予約ボタンを読み込めませんでした";
  }
  const set = state?.uri ? state.links.some((l) => l.uri === state.uri) : false;
  return (
    <div className="space-y-2 border-t border-border pt-4">
      <p className="text-[13px] font-medium">Google の「予約」ボタン</p>
      {error && <p className="text-[13px] text-danger">{error}</p>}
      {state && (
        <>
          <p className="text-[12px] leading-relaxed text-soft">
            {set
              ? "この管理画面の Web 予約ページが設定されています。"
              : state.links.length
                ? `いまの行き先: ${state.links.map((l) => l.uri).join("、")}`
                : "まだ設定されていません。"}
            {state.uri && <span className="block font-mono">{state.uri}</span>}
          </p>
          {/* 設定したあとも同じ場所に残し、結果の文が消えないようにする */}
          {!ro && <ActionButton run={pushBookingLink} label={set ? "設定済み" : "Web 予約ページを設定"} pendingLabel="設定中…" className={set ? "btn-secondary" : "btn-primary"} disabled={!state.uri || set} />}
        </>
      )}
    </div>
  );
}
