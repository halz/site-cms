import { CheckIcon } from "@/lp/host/ui";
import { SETUP_STEPS } from "@/lp/core/setup";

/**
 * 手順の表示(実際にある 3 つだけ)。いまの手順に aria-current="step"。終わった手順は印(✓)つき。
 * 幅が 520px より狭いときは、いまの手順だけ文字を見せる(ほかは、読み上げ用に残す)。幅は画面ではなく、この表示の幅で決める(管理画面だけ)
 */
export function SetupStepper({ current }: { current: 1 | 2 | 3 }) {
  return (
    <nav aria-label="手順" className="@container mb-5">
      <ol className="flex items-center gap-2 text-[13px]" data-testid="setup-stepper">
        {SETUP_STEPS.map((s) => {
          const state = s.n < current ? "done" : s.n === current ? "now" : "next";
          return (
            <li key={s.n} aria-current={state === "now" ? "step" : undefined} data-step={s.n} data-state={state} className={`flex items-center gap-2 ${state === "now" ? "min-w-0 font-semibold text-foreground" : "text-soft"}`}>
              <span
                aria-hidden
                className={`inline-flex size-6 shrink-0 items-center justify-center rounded-full border text-[12px] tabular-nums ${
                  state === "now" ? "border-primary bg-primary text-white" : state === "done" ? "border-primary bg-accent-soft text-accent" : "border-line-strong bg-card text-soft"
                }`}
              >
                {state === "done" ? <CheckIcon className="size-3" /> : s.n}
              </span>
              <span className={state === "now" ? "truncate" : "@max-[520px]:sr-only"}>
                {state === "done" && <span className="sr-only">済み: </span>}
                {s.label}
              </span>
              {s.n < SETUP_STEPS.length && <span aria-hidden className="h-px w-4 shrink-0 bg-line-strong @min-[520px]:w-8" />}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
