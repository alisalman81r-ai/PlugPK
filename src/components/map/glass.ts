// src/components/map/glass.ts
//
// The black glass the map pages' panels are made of — the Charge Map's
// station panel and the Route Planner — kept in one place so the two read as
// one material. A plain module, so Tailwind sees every class as a literal.

/**
 * The panel itself. The map shows through, blurred and a little more
 * saturated, under an ink tint deep enough for white type. Without
 * backdrop-filter support, or when the visitor's system asks for less
 * transparency, it is solid ink instead. Phones use GLASS_SOLID: blurring a
 * moving map costs a phone more than it is worth.
 */
export const GLASS_SHELL =
  'bg-[#0E1012] supports-[backdrop-filter]:bg-[#0B0C0E]/[0.82] supports-[backdrop-filter]:backdrop-blur-2xl supports-[backdrop-filter]:backdrop-saturate-150 [@media(prefers-reduced-transparency:reduce)]:!bg-[#0E1012] [@media(prefers-reduced-transparency:reduce)]:!backdrop-filter-none'
export const GLASS_SOLID = 'bg-[#0E1012]'
/** One element that is a phone's sheet below lg and a desktop panel from lg: solid, then glass. */
export const GLASS_SHELL_LG =
  'bg-[#0E1012] lg:supports-[backdrop-filter]:bg-[#0B0C0E]/[0.82] lg:supports-[backdrop-filter]:backdrop-blur-2xl lg:supports-[backdrop-filter]:backdrop-saturate-150 [@media(prefers-reduced-transparency:reduce)]:!bg-[#0E1012] [@media(prefers-reduced-transparency:reduce)]:!backdrop-filter-none'

/** Light in the glass: a volt glow from the top corner and a fainter one low on the far side. */
export const GLASS_GLOW =
  'pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(90%_55%_at_0%_0%,rgba(212,255,58,.16),transparent_60%),radial-gradient(70%_40%_at_100%_100%,rgba(212,255,58,.06),transparent_70%)]'

/** The glass edge, laid over everything: a bright top lip and a hairline all round. */
export const GLASS_EDGE =
  'pointer-events-none absolute inset-0 z-[5] rounded-[inherit] bg-[linear-gradient(160deg,rgba(255,255,255,.07),transparent_26%)] shadow-[inset_0_1px_0_rgba(255,255,255,.14),inset_0_0_0_1px_rgba(255,255,255,.07)]'

/** The panel's frame on the map: a dark hairline and a deep shadow. */
export const GLASS_FRAME = 'border border-black/40 shadow-[0_30px_80px_-20px_rgba(11,12,14,.7)]'

/** A scrolling column inside the glass. */
export const GLASS_SCROLL =
  'overflow-y-auto overscroll-contain [scrollbar-color:rgba(255,255,255,.16)_transparent] [scrollbar-width:thin]'

/** A small mono label over a control. */
export const GLASS_LABEL = 'font-mono text-[10.5px] font-semibold uppercase tracking-[0.16em] text-white/45'

/** A text field on the glass. */
export const GLASS_FIELD =
  'h-12 w-full rounded-[14px] border border-white/10 bg-white/[0.05] px-4 text-[15px] text-white outline-none [transition:border-color_.2s,background-color_.2s,box-shadow_.2s] placeholder:text-white/35 hover:border-white/20 focus:border-volt/60 focus:bg-white/[0.08] focus:shadow-[0_0_0_3px_rgba(212,255,58,.16)]'

/** A dropdown list opened from a field on the glass. */
export const GLASS_MENU =
  'rounded-[18px] border border-white/10 bg-[#15171A] p-1.5 text-white shadow-[0_24px_60px_-20px_rgba(0,0,0,.8)] [scrollbar-color:rgba(255,255,255,.16)_transparent] [scrollbar-width:thin]'

/** A card sitting on the glass (a stop, a route, a summary tile). */
export const GLASS_CARD = 'rounded-[18px] border border-white/[0.07] bg-white/[0.04]'
