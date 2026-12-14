// src/components/app/app-icons.tsx
//
// The icons the /app page uses, drawn from landing-v2 app.html's SVG sprite
// (#i-pin, #i-route, …) path for path, so the page matches the design rather
// than a near neighbour from the site's general icon set. Decorative: every
// one sits beside text that says the same thing.

import * as React from 'react'

export type AppIconName =
  | 'pin'
  | 'route'
  | 'gauge'
  | 'car'
  | 'users'
  | 'grid'
  | 'phone'
  | 'arrow'
  | 'map'
  | 'plug'
  | 'search'
  | 'calc'
  | 'scale'
  | 'battery'
  | 'wrench'
  | 'user'

const STROKE = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.7 } as const

const PATHS: Record<AppIconName, React.ReactNode> = {
  pin: (
    <g {...STROKE}>
      <path d="M12 21s7-6.1 7-11.5A7 7 0 0 0 5 9.5C5 14.9 12 21 12 21z" />
      <circle cx="12" cy="9.5" r="2.5" />
    </g>
  ),
  route: (
    <g {...STROKE} strokeLinecap="round">
      <circle cx="6" cy="19" r="2" />
      <circle cx="18" cy="5" r="2" />
      <path d="M8 19h8.5a3.5 3.5 0 0 0 0-7h-9a3.5 3.5 0 0 1 0-7H16" />
    </g>
  ),
  gauge: (
    <g {...STROKE} strokeLinecap="round">
      <path d="M4.2 17.5a9 9 0 1 1 15.6 0" />
      <path d="m12 14 4.5-5" />
      <circle cx="12" cy="14" r="1.6" />
    </g>
  ),
  car: (
    <g {...STROKE} strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 15v-3l2-4.5A2 2 0 0 1 7.8 6.3h8.4A2 2 0 0 1 18 7.5l2 4.5v3a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1z" />
      <path d="M4 12h16M6.5 16v2M17.5 16v2" />
    </g>
  ),
  users: (
    <g {...STROKE} strokeLinecap="round">
      <circle cx="9" cy="8.5" r="3.5" />
      <path d="M2.5 19.5c.9-3 3.4-4.8 6.5-4.8s5.6 1.8 6.5 4.8" />
      <path d="M15.5 5.3a3.5 3.5 0 0 1 0 6.4M18 14.9c1.7.7 2.9 2.3 3.5 4.6" />
    </g>
  ),
  grid: (
    <g {...STROKE}>
      <rect x="4" y="4" width="7" height="7" rx="1.5" />
      <rect x="13" y="4" width="7" height="7" rx="1.5" />
      <rect x="4" y="13" width="7" height="7" rx="1.5" />
      <rect x="13" y="13" width="7" height="7" rx="1.5" />
    </g>
  ),
  phone: (
    <g {...STROKE} strokeLinecap="round">
      <rect x="6.5" y="2.5" width="11" height="19" rx="2.5" />
      <path d="M10.5 18.5h3" />
    </g>
  ),
  arrow: (
    <path
      d="M5 12h14m-6-6 6 6-6 6"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  ),
  map: (
    <path
      d="M3 6.5 9 4l6 2.5L21 4v13.5L15 20l-6-2.5L3 20zM9 4v13.5M15 6.5V20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinejoin="round"
    />
  ),
  plug: (
    <g fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <path d="M9 2v5M15 2v5M6 7h12v4a6 6 0 0 1-12 0zM12 17v5" />
    </g>
  ),
  search: (
    <g fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </g>
  ),
  calc: (
    <g {...STROKE} strokeLinecap="round" strokeLinejoin="round">
      <rect x="5" y="2.5" width="14" height="19" rx="2.5" />
      <path d="M8.5 6.5h7v3h-7zM8.5 13.5h.01M12 13.5h.01M15.5 13.5h.01M8.5 17.5h.01M12 17.5h.01M15.5 17.5h.01" />
    </g>
  ),
  scale: (
    <g {...STROKE} strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 3v18M7 21h10M5 7h14M12 5.5 5 7M12 5.5 19 7" />
      <path d="m5 7-3 6.5a3 3 0 0 0 6 0zM19 7l-3 6.5a3 3 0 0 0 6 0z" />
    </g>
  ),
  battery: (
    <g {...STROKE} strokeLinejoin="round">
      <rect x="7" y="4" width="10" height="17" rx="2" />
      <path d="M10 2h4" />
      <path d="m12.6 8.5-2.2 3.5h3.2l-2.2 3.5" />
    </g>
  ),
  wrench: (
    <path
      d="M14.7 4.3a4.5 4.5 0 0 0-5.5 5.7l-5 5a1.8 1.8 0 0 0 0 2.5l1.3 1.3a1.8 1.8 0 0 0 2.5 0l5-5a4.5 4.5 0 0 0 5.7-5.5l-2.8 2.8-2.8-.8-.8-2.8z"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinejoin="round"
    />
  ),
  user: (
    <g {...STROKE}>
      <circle cx="12" cy="12" r="9.5" />
      <circle cx="12" cy="10" r="3" />
      <path d="M6.5 18.5c1.4-2 3.3-3 5.5-3s4.1 1 5.5 3" />
    </g>
  ),
}

export function AppIcon({ name, className }: { name: AppIconName; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" className={className}>
      {PATHS[name]}
    </svg>
  )
}
