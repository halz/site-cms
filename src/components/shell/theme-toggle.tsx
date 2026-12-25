"use client";

import { useSyncExternalStore } from "react";
import { MonitorIcon, MoonIcon, SunIcon } from "@/components/icons";

type Mode = "light" | "dark" | "system";

const listeners = new Set<() => void>();
function read(): Mode {
  try {
    const v = localStorage.getItem("theme");
    return v === "light" || v === "dark" ? v : "system";
  } catch {
    return "system";
  }
}
function apply(mode: Mode) {
  const dark = mode === "dark" || (mode === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
}
function setMode(mode: Mode) {
  try {
    if (mode === "system") localStorage.removeItem("theme");
    else localStorage.setItem("theme", mode);
  } catch {}
  apply(mode);
  listeners.forEach((l) => l());
}
function subscribe(cb: () => void) {
  listeners.add(cb);
  // 「端末に合わせる」中に OS 側が切り替わったら追従する
  const mq = matchMedia("(prefers-color-scheme: dark)");
  const onChange = () => {
    if (read() === "system") apply("system");
  };
  mq.addEventListener("change", onChange);
  return () => {
    listeners.delete(cb);
    mq.removeEventListener("change", onChange);
  };
}

const OPTIONS: { mode: Mode; label: string; Icon: typeof SunIcon }[] = [
  { mode: "light", label: "ライト", Icon: SunIcon },
  { mode: "dark", label: "ダーク", Icon: MoonIcon },
  { mode: "system", label: "端末に合わせる", Icon: MonitorIcon },
];

export function ThemeToggle() {
  const mode = useSyncExternalStore(subscribe, read, () => "system" as Mode);
  return (
    <div role="radiogroup" aria-label="表示テーマ" className="flex rounded-lg bg-muted p-0.5">
      {OPTIONS.map(({ mode: m, label, Icon }) => (
        <button
          key={m}
          type="button"
          role="radio"
          aria-checked={mode === m}
          title={label}
          onClick={() => setMode(m)}
          className={`flex min-h-11 flex-1 items-center justify-center rounded-md transition-colors duration-150 ${
            mode === m ? "bg-secondary text-foreground shadow-raised" : "text-subtle hover:text-icon"
          }`}
        >
          <Icon className="size-3.5" />
          <span className="sr-only">{label}</span>
        </button>
      ))}
    </div>
  );
}
