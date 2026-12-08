"use client";

// 1 つだけ選ぶ選択肢の組(スタイル・色の決め方・プリセット・余白の密度・書体)。ARIA のラジオグループ(role=radiogroup / radio)で、キーボードの操作は標準のラジオと同じ:
//  ・Tab で組に入るのは 1 回だけ(選んでいる項目へ。何も選んでいなければ先頭)。組の中は矢印キーで動く
//  ・→ ↓ = 次、← ↑ = 前(端では反対側へ回る)、Home = 先頭、End = 末尾。動いたら、そのまま選ぶ
// (これまでは role=group + aria-pressed のボタンの並びで、Tab で 1 つずつ辿っていた)
import { type KeyboardEvent, type ReactNode, useRef } from "react";

export type RadioOption<T extends string> = {
  value: T;
  /** 選択肢の中身 */
  children: ReactNode;
  /** ボタンに足す属性・クラス(data-*) */
  className: string;
  data?: Record<string, string>;
};

export function RadioGroup<T extends string>({
  label,
  value,
  options,
  onSelect,
  className,
}: {
  /** 組の名前(スクリーンリーダーが読む) */
  label: string;
  /** いま選んでいる値(どれでもなければ undefined) */
  value: T | undefined;
  options: RadioOption<T>[];
  onSelect: (v: T) => void;
  className?: string;
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const selected = options.findIndex((o) => o.value === value);
  // Tab で入る 1 つ: 選んでいる項目。何も選んでいなければ先頭
  const tabbable = selected >= 0 ? selected : 0;

  const move = (to: number) => {
    const i = (to + options.length) % options.length;
    refs.current[i]?.focus();
    onSelect(options[i].value);
  };
  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    const step = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
    if (step) move(i + step);
    else if (e.key === "Home") move(0);
    else if (e.key === "End") move(options.length - 1);
    else return;
    e.preventDefault();
  };

  return (
    <div role="radiogroup" aria-label={label} className={className}>
      {options.map((o, i) => (
        <button
          key={o.value}
          ref={(el) => {
            refs.current[i] = el;
          }}
          type="button"
          role="radio"
          aria-checked={selected === i}
          tabIndex={i === tabbable ? 0 : -1}
          onClick={() => onSelect(o.value)}
          onKeyDown={(e) => onKeyDown(e, i)}
          className={o.className}
          {...o.data}
        >
          {o.children}
        </button>
      ))}
    </div>
  );
}
