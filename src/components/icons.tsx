const PATHS = {
  street: "M6 21V9M6 9l-2.500-3L6 3l2.500 3zM18 21v-8M18 13l-2.500-3L18 7l2.500 3zM2 21h20",
  incident: "M12 3v3M12 18v3M3 12h3M18 12h3M5.600 5.600l2.200 2.200M16.200 16.200l2.200 2.200M9 9l6 6M15 9l-6 6",
  bell: "M6 16V11a6 6 0 0 1 12 0v5l1.500 2h-15zM10 21h4",
  page: "M5 3h14v18H5zM8.500 8h7M8.500 12v4M12 12v4M15.500 12v4",
  plus: "M12 5v14M5 12h14",
  out: "M10 4H5v16h5M14 8l4 4-4 4M18 12H9",
  open: "M9 5h10v10M19 5L6 18",
  back: "M11 6l-6 6 6 6M5 12h14",
} as const;

export function Icon({ name, size = 20 }: { name: keyof typeof PATHS; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={PATHS[name]} />
    </svg>
  );
}

export function Logo() {
  return (
    <svg width="34" height="34" viewBox="0 0 32 32" aria-hidden>
      <rect width="32" height="32" rx="9" fill="#2a2d58" />
      <path d="M16 5v3M11 12q5-7 10 0l2 6-4 7h-6l-4-7z" fill="#ffd98a" stroke="#ffd98a" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" />
      <path d="M16 12v13M9.500 18h13" stroke="#2a2d58" strokeWidth="1.2" />
    </svg>
  );
}
