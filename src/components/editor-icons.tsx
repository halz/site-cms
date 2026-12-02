// 編集画面だけで使う線アイコン(14px グリッド。src/components/icons.tsx と同じ描き方)
type P = { className?: string };

function Svg({ className = "", children }: P & { children: React.ReactNode }) {
  const cls = /(^|\s)size-/.test(className) ? className : `size-3.5 ${className}`.trim();
  return (
    <svg viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth={1.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden className={cls}>
      {children}
    </svg>
  );
}

export const UndoIcon = (p: P) => (
  <Svg {...p}>
    <path d="M4.5 3 2 5.5 4.5 8" />
    <path d="M2 5.5h6.2a3.3 3.3 0 0 1 0 6.6H6" />
  </Svg>
);
export const RedoIcon = (p: P) => (
  <Svg {...p}>
    <path d="M9.5 3 12 5.5 9.5 8" />
    <path d="M12 5.5H5.8a3.3 3.3 0 0 0 0 6.6H8" />
  </Svg>
);
export const CopyIcon = (p: P) => (
  <Svg {...p}>
    <rect x="4.6" y="4.6" width="7.4" height="7.4" rx="1.4" />
    <path d="M9.4 4.6V3.4A1.4 1.4 0 0 0 8 2H3.4A1.4 1.4 0 0 0 2 3.4V8a1.4 1.4 0 0 0 1.4 1.4h1.2" />
  </Svg>
);
export const EyeIcon = (p: P) => (
  <Svg {...p}>
    <path d="M1.4 7S3.4 3 7 3s5.6 4 5.6 4-2 4-5.6 4S1.4 7 1.4 7Z" />
    <circle cx="7" cy="7" r="1.6" />
  </Svg>
);
export const EyeOffIcon = (p: P) => (
  <Svg {...p}>
    <path d="M5.6 3.2A5.6 5.6 0 0 1 7 3c3.6 0 5.6 4 5.6 4a9.6 9.6 0 0 1-1.5 2M9 10.6A5.4 5.4 0 0 1 7 11C3.4 11 1.4 7 1.4 7a9.7 9.7 0 0 1 2.2-2.6" />
    <path d="M2 2l10 10" />
  </Svg>
);
export const SmartphoneIcon = (p: P) => (
  <Svg {...p}>
    <rect x="3.6" y="1.4" width="6.8" height="11.2" rx="1.4" />
    <path d="M6.2 10.6h1.6" />
  </Svg>
);
export const ImageIcon = (p: P) => (
  <Svg {...p}>
    <rect x="1.6" y="2.4" width="10.8" height="9.2" rx="1.4" />
    <circle cx="5" cy="5.6" r="1" />
    <path d="m12.4 9.2-3-3-5.6 5.4" />
  </Svg>
);
export const LayersIcon = (p: P) => (
  <Svg {...p}>
    <path d="M7 1.8 12.4 4.6 7 7.4 1.6 4.6Z" />
    <path d="m1.6 7.2 5.4 2.8 5.4-2.8M1.6 9.6l5.4 2.8 5.4-2.8" />
  </Svg>
);
export const SparkleIcon = (p: P) => (
  <Svg {...p}>
    <path d="M7 1.8 8.2 5.2a1.4 1.4 0 0 0 .6.6L12.2 7l-3.4 1.2a1.4 1.4 0 0 0-.6.6L7 12.2 5.8 8.8a1.4 1.4 0 0 0-.6-.6L1.8 7l3.4-1.2a1.4 1.4 0 0 0 .6-.6Z" />
  </Svg>
);
/** 口コミ・集客(星) */
export const StarIcon = (p: P) => (
  <Svg {...p}>
    <path d="m7 1.8 1.6 3.3 3.6.5-2.6 2.5.6 3.6L7 10l-3.2 1.7.6-3.6-2.6-2.5 3.6-.5z" />
  </Svg>
);
/** Instagram 連携(角の丸い四角とレンズ) */
export const InstagramIcon = (p: P) => (
  <Svg {...p}>
    <rect x="2" y="2" width="10" height="10" rx="3" />
    <circle cx="7" cy="7" r="2.3" />
    <path d="M10 4h.01" />
  </Svg>
);
/** Google 連携(地図のピン) */
export const MapPinIcon = (p: P) => (
  <Svg {...p}>
    <path d="M7 12.5S3 8.9 3 5.9a4 4 0 1 1 8 0c0 3-4 6.6-4 6.6z" />
    <circle cx="7" cy="5.9" r="1.4" />
  </Svg>
);
