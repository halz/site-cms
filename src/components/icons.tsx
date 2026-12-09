// 14px グリッドの線アイコン(線幅1.4・丸端)。色は currentColor
type P = { className?: string };

function Svg({ className = "", children }: P & { children: React.ReactNode }) {
  // サイズ指定がなければ 14px にする(色だけ指定しても巨大化しないように)
  const cls = /(^|\s)size-/.test(className) ? className : `size-3.5 ${className}`.trim();
  return (
    <svg
      viewBox="0 0 14 14"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.4}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      className={cls}
    >
      {children}
    </svg>
  );
}

export const HomeIcon = (p: P) => (
  <Svg {...p}>
    <path d="M2 6.2 7 2l5 4.2V12H8.6V8.8H5.4V12H2z" />
  </Svg>
);
export const CalendarIcon = (p: P) => (
  <Svg {...p}>
    <rect x="1.8" y="2.6" width="10.4" height="9.6" rx="1.8" />
    <path d="M1.8 5.6h10.4M4.6 1.4v2.4M9.4 1.4v2.4" />
  </Svg>
);
export const CalendarGridIcon = (p: P) => (
  <Svg {...p}>
    <rect x="1.8" y="2.6" width="10.4" height="9.6" rx="1.8" />
    <path d="M1.8 5.6h10.4M5.3 5.6v6.6M8.7 5.6v6.6M1.8 8.9h10.4" />
  </Svg>
);
export const WeekStripIcon = (p: P) => (
  <Svg {...p}>
    <rect x="1.4" y="4.2" width="11.2" height="5.6" rx="1.4" />
    <path d="M4.2 4.2v5.6M7 4.2v5.6M9.8 4.2v5.6" />
  </Svg>
);
export const ReceiptIcon = (p: P) => (
  <Svg {...p}>
    <path d="M3 1.8h8v10.4l-1.6-1-1.2 1-1.2-1-1.2 1-1.2-1-1.6 1z" />
    <path d="M5 4.8h4M5 7.2h4" />
  </Svg>
);
export const UsersIcon = (p: P) => (
  <Svg {...p}>
    <circle cx="5.2" cy="4.6" r="2.2" />
    <path d="M1.6 11.8c.5-2 1.9-3.2 3.6-3.2s3.1 1.2 3.6 3.2" />
    <path d="M9.4 2.6a2.2 2.2 0 0 1 0 4M10.6 8.8c.9.5 1.5 1.5 1.8 3" />
  </Svg>
);
export const ChatIcon = (p: P) => (
  <Svg {...p}>
    <path d="M2 2.6h10v7H6.2L3.4 12V9.6H2z" />
  </Svg>
);
export const TagIcon = (p: P) => (
  <Svg {...p}>
    <path d="M1.8 1.8h5l5.4 5.4-5 5-5.4-5.4z" />
    <circle cx="4.6" cy="4.6" r=".8" />
  </Svg>
);
export const ChartIcon = (p: P) => (
  <Svg {...p}>
    <path d="M2 12h10M3.6 9.6V7.4M6.2 9.6V4.2M8.8 9.6V6M11.4 9.6V2.8" />
  </Svg>
);
export const TableIcon = (p: P) => (
  <Svg {...p}>
    <rect x="1.8" y="2" width="10.4" height="10" rx="1.6" />
    <path d="M1.8 5.4h10.4M5.4 5.4V12" />
  </Svg>
);
export const ScissorsIcon = (p: P) => (
  <Svg {...p}>
    <circle cx="3.6" cy="3.6" r="1.8" />
    <circle cx="3.6" cy="10.4" r="1.8" />
    <path d="M5 4.8 12 11M5 9.2 12 3" />
  </Svg>
);
export const GearIcon = (p: P) => (
  <Svg {...p}>
    <circle cx="7" cy="7" r="1.9" />
    <path d="M7 1.4v1.4M7 11.2v1.4M12.6 7h-1.4M2.8 7H1.4M10.96 3.04l-1 1M4.04 9.96l-1 1M10.96 10.96l-1-1M4.04 4.04l-1-1" />
  </Svg>
);
export const ShieldIcon = (p: P) => (
  <Svg {...p}>
    <path d="M7 1.4 2.4 3.2v3.4c0 2.8 2 4.8 4.6 5.8 2.6-1 4.6-3 4.6-5.8V3.2L7 1.4Z" />
    <path d="m5.1 7 1.3 1.3 2.5-2.6" />
  </Svg>
);
/** API(差し込みプラグ) */
export const PlugIcon = (p: P) => (
  <Svg {...p}>
    <path d="M5 1.6v2.6M9 1.6v2.6" />
    <path d="M3.4 4.2h7.2v2.2a3.6 3.6 0 0 1-7.2 0V4.2Z" />
    <path d="M7 10v2.4" />
  </Svg>
);
export const PlusIcon = (p: P) => (
  <Svg {...p}>
    <path d="M7 2.4v9.2M2.4 7h9.2" />
  </Svg>
);
export const SearchIcon = (p: P) => (
  <Svg {...p}>
    <circle cx="6.2" cy="6.2" r="4.2" />
    <path d="m9.4 9.4 2.8 2.8" />
  </Svg>
);
export const BellIcon = (p: P) => (
  <Svg {...p}>
    <path d="M3.4 6a3.6 3.6 0 0 1 7.2 0c0 3 1.2 4.2 1.2 4.2H2.2S3.4 9 3.4 6z" />
    <path d="M5.8 12.2a1.4 1.4 0 0 0 2.4 0" />
  </Svg>
);
export const MenuIcon = (p: P) => (
  <Svg {...p}>
    <path d="M2 3.6h10M2 7h10M2 10.4h10" />
  </Svg>
);
export const XIcon = (p: P) => (
  <Svg {...p}>
    <path d="m3.4 3.4 7.2 7.2M10.6 3.4l-7.2 7.2" />
  </Svg>
);
export const ChevronLeft = (p: P) => (
  <Svg {...p}>
    <path d="M8.6 3.2 4.8 7l3.8 3.8" />
  </Svg>
);
export const ChevronRight = (p: P) => (
  <Svg {...p}>
    <path d="M5.4 3.2 9.2 7l-3.8 3.8" />
  </Svg>
);
export const ChevronDown = (p: P) => (
  <Svg {...p}>
    <path d="M3.4 5.4 7 9l3.6-3.6" />
  </Svg>
);
export const ClockIcon = (p: P) => (
  <Svg {...p}>
    <circle cx="7" cy="7" r="5.2" />
    <path d="M7 4.2V7l1.8 1.2" />
  </Svg>
);
export const PhoneIcon = (p: P) => (
  <Svg {...p}>
    <path d="M3 1.8h2l1 2.6-1.3.9a6.4 6.4 0 0 0 3 3l.9-1.3 2.6 1v2c0 .6-.5 1.2-1.2 1.2A9.6 9.6 0 0 1 1.8 3c0-.7.6-1.2 1.2-1.2z" />
  </Svg>
);
export const YenIcon = (p: P) => (
  <Svg {...p}>
    <path d="M3.6 2 7 6.6 10.4 2M7 6.6V12M4.4 7.6h5.2M4.4 9.6h5.2" />
  </Svg>
);
export const CheckIcon = (p: P) => (
  <Svg {...p}>
    <path d="m2.8 7.2 2.8 2.8 5.6-6" />
  </Svg>
);
export const SunIcon = (p: P) => (
  <Svg {...p}>
    <circle cx="7" cy="7" r="2.6" />
    <path d="M7 1v1.2M7 11.8V13M13 7h-1.2M2.2 7H1M11.24 2.76l-.85.85M3.61 10.39l-.85.85M11.24 11.24l-.85-.85M3.61 3.61l-.85-.85" />
  </Svg>
);
export const MoonIcon = (p: P) => (
  <Svg {...p}>
    <path d="M11.8 8.4A5 5 0 1 1 5.6 2.2a4 4 0 0 0 6.2 6.2z" />
  </Svg>
);
export const MonitorIcon = (p: P) => (
  <Svg {...p}>
    <rect x="1.6" y="2.2" width="10.8" height="7.4" rx="1.4" />
    <path d="M5 12h4M7 9.6V12" />
  </Svg>
);
export const LogoutIcon = (p: P) => (
  <Svg {...p}>
    <path d="M5.4 12H3a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1h2.4M9.2 9.8 12 7 9.2 4.2M12 7H5.4" />
  </Svg>
);
export const ArrowRightIcon = (p: P) => (
  <Svg {...p}>
    <path d="M2.6 7h8.8M8 3.6 11.4 7 8 10.4" />
  </Svg>
);
export const WalletIcon = (p: P) => (
  <Svg {...p}>
    <rect x="1.6" y="3" width="10.8" height="8.6" rx="1.6" />
    <path d="M1.6 5.4h10.8M9.4 8.4h.8" />
  </Svg>
);
export const BoxIcon = (p: P) => (
  <Svg {...p}>
    <path d="M7 1.6 12.2 4v6L7 12.4 1.8 10V4z" />
    <path d="M1.8 4 7 6.4 12.2 4M7 6.4v6" />
  </Svg>
);
export const TruckIcon = (p: P) => (
  <Svg {...p}>
    <path d="M1.4 3.4h7.2v6H1.4zM8.6 5.4h2.4l1.6 2v2H8.6" />
    <circle cx="3.8" cy="10.6" r="1.1" />
    <circle cx="10.2" cy="10.6" r="1.1" />
  </Svg>
);
export const ScanIcon = (p: P) => (
  <Svg {...p}>
    <path d="M1.6 4.2V2.8c0-.7.5-1.2 1.2-1.2h1.4M9.8 1.6h1.4c.7 0 1.2.5 1.2 1.2v1.4M12.4 9.8v1.4c0 .7-.5 1.2-1.2 1.2H9.8M4.2 12.4H2.8c-.7 0-1.2-.5-1.2-1.2V9.8" />
    <path d="M4.2 4.6v4.8M6.2 4.6v4.8M8 4.6v4.8M9.8 4.6v4.8" />
  </Svg>
);
export const ClipboardIcon = (p: P) => (
  <Svg {...p}>
    <rect x="2.4" y="2.4" width="9.2" height="10" rx="1.6" />
    <path d="M5 1.6h4v1.8H5zM4.8 6.6l1.2 1.2 2.4-2.4M4.8 10h4.4" />
  </Svg>
);
export const CameraIcon = (p: P) => (
  <Svg {...p}>
    <path d="M1.6 4.6c0-.6.5-1 1-1h1.8l1-1.6h3.2l1 1.6h1.8c.6 0 1 .4 1 1v6.2c0 .6-.4 1-1 1H2.6c-.5 0-1-.4-1-1z" />
    <circle cx="7" cy="7.4" r="2.2" />
  </Svg>
);
export const UploadIcon = (p: P) => (
  <Svg {...p}>
    <path d="M7 9V2.2M4.2 5 7 2.2 9.8 5M2 9.6v1.6c0 .7.5 1.2 1.2 1.2h7.6c.7 0 1.2-.5 1.2-1.2V9.6" />
  </Svg>
);
export const DownloadIcon = (p: P) => (
  <Svg {...p}>
    <path d="M7 2.2V9M4.2 6.2 7 9l2.8-2.8M2 9.6v1.6c0 .7.5 1.2 1.2 1.2h7.6c.7 0 1.2-.5 1.2-1.2V9.6" />
  </Svg>
);
export const TrashIcon = (p: P) => (
  <Svg {...p}>
    <path d="M2.2 3.6h9.6M5.4 3.6V2.2h3.2v1.4M3.4 3.6l.6 8.2c0 .3.3.6.6.6h4.8c.3 0 .6-.3.6-.6l.6-8.2" />
  </Svg>
);
export const ChevronUp = (p: P) => (
  <Svg {...p}>
    <path d="M3.4 8.6 7 5l3.6 3.6" />
  </Svg>
);
/** 丸の中に i(お知らせ・補足。⚠ のような警告ではない) */
export const InfoIcon = (p: P) => (
  <Svg {...p}>
    <circle cx="7" cy="7" r="5.6" />
    <path d="M7 6.4v3.2M7 4.2v.1" />
  </Svg>
);
export const AlertIcon = (p: P) => (
  <Svg {...p}>
    <path d="M7 1.8 12.6 11.8H1.4z" />
    <path d="M7 5.6v2.8M7 10.2v.1" />
  </Svg>
);
