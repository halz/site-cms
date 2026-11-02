"use client";

import { useId } from "react";

/**
 * 色を選ぶチップ。押すと端末の色選択ダイアログが開く(input[type=color])。
 * 見た目はその色で塗ったチップ + 色コード
 */
export function ColorChip({
  value,
  onChange,
  name,
  label,
  disabled,
  size = "md",
}: {
  value: string;
  onChange?: (hex: string) => void;
  /** フォームで送るときの name(非制御) */
  name?: string;
  label: string;
  disabled?: boolean;
  size?: "sm" | "md";
}) {
  const id = useId();
  const box = size === "sm" ? "size-6" : "size-8";
  return (
    <label htmlFor={id} className={`inline-flex items-center gap-2 ${disabled ? "opacity-50" : "cursor-pointer"}`} title={label}>
      <span className={`${box} shrink-0 rounded-md border border-black/10 shadow-inner ring-offset-1 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary`} style={{ background: value }}>
        <input
          id={id}
          type="color"
          name={name}
          aria-label={label}
          disabled={disabled}
          {...(onChange ? { value, onChange: (e) => onChange(e.target.value) } : { defaultValue: value })}
          className="size-full cursor-pointer opacity-0"
        />
      </span>
      <span className="text-[12px] tabular-nums text-subtle uppercase">{value}</span>
    </label>
  );
}
