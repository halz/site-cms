"use client";

import { useSyncExternalStore } from "react";
import { DayTimeline } from "./day-timeline";
import { HorizontalTimeline } from "./horizontal-timeline";

type Props = React.ComponentProps<typeof DayTimeline> & { staff?: { id: number; name: string; role?: string | null }[] };

const KEY = "timeline-view";
const SPANS = [
  { h: 3, label: "3h" },
  { h: 6, label: "6h" },
  { h: 0, label: "1日" },
];

/** タイムラインの表示切替: 横(時間が横・既定。仕様書の形) / 縦(従来)。選択は端末に記憶 */
/** 端末に記憶する表示設定(localStorage)。effect で setState せずに useSyncExternalStore で読む */
const EVENT = "timeline-view-change";
function subscribe(cb: () => void) {
  window.addEventListener(EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(EVENT, cb);
    window.removeEventListener("storage", cb);
  };
}
function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function write(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {}
  window.dispatchEvent(new Event(EVENT));
}

export function TimelineView(props: Props) {
  const modeRaw = useSyncExternalStore(subscribe, () => read(KEY), () => null);
  const spanRaw = useSyncExternalStore(subscribe, () => read(`${KEY}-span`), () => null);
  const mode: "h" | "v" = modeRaw === "v" ? "v" : "h";
  const span = [0, 3, 6].includes(Number(spanRaw)) && spanRaw != null ? Number(spanRaw) : 3;
  const choose = (m: "h" | "v") => write(KEY, m);
  const chooseSpan = (s: number) => write(`${KEY}-span`, String(s));
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <div className="flex rounded-lg border border-border bg-secondary p-0.5 text-[12px]">
          {(["h", "v"] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => choose(m)}
              className={`h-7 rounded-md px-2.5 transition-colors ${mode === m ? "bg-primary text-primary-foreground shadow-raised" : "text-soft hover:bg-hover"}`}
              aria-pressed={mode === m}
            >
              {m === "h" ? "横" : "縦"}
            </button>
          ))}
        </div>
        {mode === "h" && (
          <div className="flex rounded-lg border border-border bg-secondary p-0.5 text-[12px]" aria-label="表示する時間幅">
            {SPANS.map((s) => (
              <button
                key={s.h}
                type="button"
                onClick={() => chooseSpan(s.h)}
                className={`h-7 rounded-md px-2.5 tabular-nums transition-colors ${span === s.h ? "bg-primary text-primary-foreground shadow-raised" : "text-soft hover:bg-hover"}`}
                aria-pressed={span === s.h}
              >
                {s.label}
              </button>
            ))}
          </div>
        )}
      </div>
      {mode === "h" ? <HorizontalTimeline {...props} spanHours={span} /> : <DayTimeline {...props} />}
    </div>
  );
}
