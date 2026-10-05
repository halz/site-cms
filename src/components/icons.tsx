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
