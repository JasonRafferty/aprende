const P = {
  play: <path d="M7 4.5v15l12-7.5z" />,
  slow: <><path d="M7 4.5v15l12-7.5z" /><path d="M3 4v16" /></>,
  mic: <><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></>,
  stop: <rect x="6" y="6" width="12" height="12" rx="2" />,
  plus: <path d="M12 5v14M5 12h14" />,
  check: <path d="M5 12.5l4.5 4.5L19 7" />,
  trash: <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" />,
  spark: <path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z" />,
  pen: <path d="M4 20h4L19 9l-4-4L4 16z" />,
  x: <path d="M6 6l12 12M18 6L6 18" />,
  info: <><circle cx="12" cy="12" r="9" /><path d="M12 11v6M12 7.5v.5" /></>,
  copy: <><rect x="8" y="8" width="12" height="12" rx="2" /><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3" /></>,
  home: <path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />,
  library: <path d="M4 4h5v16H4zM10 4h5v16h-5zM16 5l4 1-3 15-4-1z" />,
  book: <path d="M5 3h11a3 3 0 0 1 3 3v15H8a3 3 0 0 1-3-3zM5 18a3 3 0 0 1 3-3h11" />,
  star: <path d="M12 3l2.6 5.6 6 .7-4.5 4.1 1.3 6L12 16.8 6.6 19.4l1.3-6L3.4 9.3l6-.7z" />,
  cog: <><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-2.8 1.17V21a2 2 0 0 1-4 0v-.09a1.65 1.65 0 0 0-2.9-1.08l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 3.09 14H3a2 2 0 0 1 0-4h.09a1.65 1.65 0 0 0 1.28-2.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 10 3.09V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 2.8 1.18l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 20.91 10H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" /></>,
  refresh: <><path d="M20 11a8 8 0 0 0-14.3-4L3 10" /><path d="M3 4v6h6" /><path d="M4 13a8 8 0 0 0 14.3 4l2.7-3" /><path d="M21 20v-6h-6" /></>,
  chart: <path d="M5 20v-7M12 20V4M19 20v-11" />,
  back: <path d="M15 5l-7 7 7 7" />,
  next: <path d="M9 5l7 7-7 7" />,
  search: <><circle cx="11" cy="11" r="6.5" /><path d="M16 16l4.5 4.5" /></>,
  flame: <path d="M12 3c1 3.5 5 5.5 5 10a5 5 0 0 1-10 0c0-2 1-3.5 2-4.5.3 1.6 1.2 2.5 2 2.5-.5-3 .2-5.6 1-8z" />,
  cloud: <path d="M7 18h10a4 4 0 0 0 .5-8A6 6 0 0 0 6 9.5 4.3 4.3 0 0 0 7 18z" />,
}
export type IconName = keyof typeof P
export const Icon = ({ n }: { n: IconName }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {P[n]}
  </svg>
)

/** The Sol de Mayo: 32 alternating straight and wavy rays around a face. */
export function Sun({ className, spin }: { className?: string; spin?: boolean }) {
  const rays = Array.from({ length: 32 }, (_, i) => (
    <path
      key={i}
      transform={`rotate(${i * 11.25})`}
      d={i % 2 ? 'M-3.5 -38 C-9 -50 4 -56 -2 -66 C6 -58 -2 -50 5 -42 C7 -60 1 -70 2 -80 C-4 -70 3 -58 -3.5 -38Z' : 'M-4.5 -38 L0 -96 L4.5 -38Z'}
    />
  ))
  return (
    <svg className={className} viewBox="-100 -100 200 200" aria-hidden="true">
      <defs>
        <radialGradient id="sg" cx="-.25" cy="-.3" r="1.1">
          <stop offset="0" stopColor="#ffe27a" /><stop offset=".6" stopColor="#f6b40e" /><stop offset="1" stopColor="#d9930a" />
        </radialGradient>
        <linearGradient id="rg" x1="0" y1="1" x2="0" y2="0">
          <stop offset="0" stopColor="#f6b40e" /><stop offset="1" stopColor="#ffd24a" />
        </linearGradient>
      </defs>
      <g className={spin ? 'rays' : undefined} fill="url(#rg)" stroke="#b9800a" strokeWidth="1" strokeLinejoin="round">{rays}</g>
      <circle r="37" fill="url(#sg)" stroke="#9a6a05" strokeWidth="2" />
      <g fill="none" stroke="#7a4f00" strokeWidth="2.2" strokeLinecap="round">
        <path d="M-22 -14 q8 -7 15 -1" /><path d="M7 -15 q7 -6 15 1" />
        <path d="M-21 -6 q6 -5 12 0 q-6 4 -12 0z" fill="#fff4cf" /><path d="M9 -6 q6 -5 12 0 q-6 4 -12 0z" fill="#fff4cf" />
        <path d="M-1 -10 q-4 12 -1 16 q3 2 6 0" />
        <path d="M-11 15 q11 8 22 0" /><path d="M-6 19 q6 2 12 0" strokeWidth="1.6" />
      </g>
      <g fill="#7a4f00"><circle cx="-15" cy="-6" r="2.4" /><circle cx="15" cy="-6" r="2.4" /></g>
      <g fill="#ffb02e" opacity=".55"><ellipse cx="-22" cy="7" rx="6" ry="3.5" /><ellipse cx="22" cy="7" rx="6" ry="3.5" /></g>
    </svg>
  )
}
