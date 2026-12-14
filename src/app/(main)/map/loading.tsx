// src/app/(main)/map/loading.tsx

/**
 * Shown while the map route resolves.
 *
 * ── Why this file is worth more than the pixels it draws ──────────────
 *
 * Next only prefetches a dynamic route as far as its nearest loading boundary.
 * Every page under (main) is dynamic — the group's layout reads cookies to name
 * the signed-in account — so before this existed there was no boundary to
 * prefetch to, and hovering or idling on a link to /map fetched nothing at all.
 * Measured on a production build: idling on the homepage produced zero requests
 * for /map, and the click that followed paid for the whole round trip with the
 * old page still on screen and nothing to show it had been heard.
 *
 * A loading boundary is what lets the router commit the navigation immediately:
 * the URL changes, this renders, and the page streams in behind it.
 *
 * ── Why it is here and not on the (main) group ────────────────────────
 *
 * A group-level boundary would cover every nested route at once, which is the
 * tempting version and the broken one. A Suspense boundary makes Next stream
 * the response, so the 200 header is flushed before the page body runs and a
 * later notFound() can no longer set a status — cars/(index)/loading.tsx
 * records exactly that: an unknown car URL came back 200 carrying the 404 body.
 * /map has no nested routes, so the boundary stops here and no [slug] route
 * loses its 404.
 *
 * ── Shaped like the page, not a spinner ───────────────────────────────
 *
 * The full-screen map stage with the station panel down the left (desktop)
 * or the search over the map and the lowered sheet at the bottom (phone), at
 * the page's own measures, so the swap is a content change and not a jump.
 */

import { MapLoadingMark } from '@/components/map/MapLoadingMark'
import { MAP_STAGE, PANEL_WIDTH } from '@/components/map/layout'

const PULSE = 'animate-pulse motion-reduce:animate-none'

export default function MapLoading() {
  return (
    <div aria-busy="true" aria-live="polite" className={`relative overflow-hidden bg-[#ECEAE3] ${MAP_STAGE}`}>
      <span className="sr-only">Loading the charging map…</span>
      <MapLoadingMark />

      {/* Phone: the search over the map and the lowered sheet. */}
      <div className="absolute inset-x-0 top-0 p-3 lg:hidden">
        <div className="h-12 w-full rounded-full border border-ink/10 bg-white shadow-e1" />
      </div>
      <div className="absolute inset-x-0 bottom-0 h-[178px] overflow-hidden rounded-t-[28px] bg-white lg:hidden">
        <div className="h-[110px] bg-ink px-5 pt-3">
          <div className="mx-auto h-1 w-10 rounded-full bg-white/25" />
          <div className={`mt-4 h-3 w-24 rounded bg-volt/30 ${PULSE}`} />
          <div className={`mt-2 h-7 w-56 rounded bg-white/10 ${PULSE}`} />
        </div>
        <div className="flex gap-1.5 px-4 py-3">
          {[84, 64, 96, 88].map((width) => (
            <div key={width} style={{ width }} className={`h-9 shrink-0 rounded-full bg-stone ${PULSE}`} />
          ))}
        </div>
      </div>

      {/* Desktop: the panel. */}
      <div
        style={{ width: PANEL_WIDTH }}
        className="absolute bottom-4 left-4 top-4 hidden overflow-hidden rounded-[28px] border border-ink/10 bg-white shadow-e4 lg:block"
      >
        <div className="bg-ink px-5 pb-5 pt-4">
          <div className={`h-3 w-24 rounded bg-volt/30 ${PULSE}`} />
          <div className={`mt-2 h-7 w-64 rounded bg-white/10 ${PULSE}`} />
          <div className="mt-4 h-12 rounded-full bg-white" />
          <div className={`mt-5 h-12 rounded-2xl bg-white/[0.07] ${PULSE}`} />
          <div className="mt-4 flex gap-1.5">
            {[64, 84, 72, 60].map((width) => (
              <div key={width} style={{ width }} className={`h-9 rounded-full bg-white/[0.08] ${PULSE}`} />
            ))}
          </div>
        </div>
        {Array.from({ length: 6 }).map((_, index) => (
          <div key={index} className="flex items-center gap-3.5 border-b border-ink/[0.06] px-5 py-3">
            <div className={`h-12 w-12 shrink-0 rounded-2xl bg-stone ${PULSE}`} />
            <div className="grid flex-1 gap-1.5">
              <div className={`h-4 w-3/4 rounded bg-stone ${PULSE}`} />
              <div className={`h-3 w-1/2 rounded bg-chalk ${PULSE}`} />
            </div>
            <div className="h-10 w-10 rounded-full border border-ink/10" />
          </div>
        ))}
      </div>
    </div>
  )
}
