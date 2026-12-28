const PATHS = {
  out: "M5 15L15 5M7 5h8v8",
  left: "M16 10H4M9 5l-5 5 5 5",
  right: "M4 10h12M11 5l5 5-5 5",
  plus: "M10 3v14M3 10h14",
  check: "M4 10.5l4 4L16 6",
  close: "M4 4l12 12M16 4L4 16",
  menu: "M2 6h16M2 14h16",
  user: "M10 10a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM3 17c1-3.500 3.800-5 7-5s6 1.500 7 5",
  pause: "M7 4v12M13 4v12",
  play: "M6 4l10 6-10 6z",
  refresh: "M16 10a6 6 0 1 1-2-4.500M16 2.500V6h-3.500",
  Facebook: "M12.500 4.500H11a2 2 0 0 0-2 2V17M6.500 10h5.500",
  Instagram: "M6 3h8a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3zM10 7a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM14 5.900v.2",
  YouTube: "M5 5h10a3 3 0 0 1 3 3v4a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3zM8.500 8v4l3.500-2z",
};

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.700" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}
