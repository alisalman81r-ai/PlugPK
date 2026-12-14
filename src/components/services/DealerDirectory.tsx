// src/components/services/DealerDirectory.tsx
'use client'

import * as React from 'react'

import { ThemedSelect } from '@/components/ui/ThemedSelect'
import { btnClass } from '@/components/v2/ui'
import type { EVService } from '@/lib/types'

import { DealerCard } from './DealerCard'

/**
 * The dealership directory, grouped by brand.
 *
 * 233 dealers in one grid was a scroll with no landmarks. Here each brand gets
 * a heading and its first three dealers, with the rest one click away, and the
 * city and brand filters narrow everything at once. The filters are mirrored
 * into the address (?city=Lahore&brand=BYD) so a filtered view can be shared
 * or bookmarked.
 *
 * A dealer that sells several brands (BMW and MINI, Changan and Deepal) is
 * listed under each of them: someone looking for a MINI should find it under
 * MINI without knowing it shares a showroom.
 */

const PREVIEW = 3
const ALL = ''

/** "Haval, GWM" → ["Haval", "GWM"]. */
function brandsOf(dealer: EVService): string[] {
  return (dealer.brands ?? '')
    .split(',')
    .map((brand) => brand.trim())
    .filter(Boolean)
}

function readParam(name: string): string {
  if (typeof window === 'undefined') return ALL
  return new URLSearchParams(window.location.search).get(name) ?? ALL
}

export interface DealerDirectoryProps {
  dealers: EVService[]
  /**
   * Inside the all-services directory, which has its own city filter, search
   * and address handling: the dealers arrive already filtered, so this hides
   * its own city select and leaves the address alone.
   */
  embedded?: boolean
  /** Mirror the filters into the address. On by default except when embedded. */
  syncUrl?: boolean
}

export function DealerDirectory({ dealers, embedded = false, syncUrl = !embedded }: DealerDirectoryProps) {
  const [city, setCity] = React.useState(ALL)
  const [brand, setBrand] = React.useState(ALL)
  const [open, setOpen] = React.useState<Set<string>>(new Set())
  const [ready, setReady] = React.useState(false)

  // Start from the address, after hydration so the server and first client
  // render agree.
  React.useEffect(() => {
    if (!syncUrl) return
    setCity(readParam('city'))
    setBrand(readParam('brand'))
    setReady(true)
  }, [syncUrl])

  // Keep the address in step, without a navigation or a scroll jump. Not
  // before the address has been read, or the first pass would erase it.
  React.useEffect(() => {
    if (!ready || !syncUrl) return
    const params = new URLSearchParams(window.location.search)
    if (city) params.set('city', city)
    else params.delete('city')
    if (brand) params.set('brand', brand)
    else params.delete('brand')
    const query = params.toString()
    window.history.replaceState(null, '', `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`)
  }, [city, brand, ready, syncUrl])

  // When the dealers handed in all share one city (the page's own filter),
  // the city label on every card says nothing.
  const oneCity = React.useMemo(() => new Set(dealers.map((dealer) => dealer.address.city)).size <= 1, [dealers])

  // A brand chosen here that the page's filters have since emptied is dropped.
  React.useEffect(() => {
    if (brand && !dealers.some((dealer) => brandsOf(dealer).includes(brand))) setBrand(ALL)
  }, [dealers, brand])

  // Option lists, with counts, so an empty choice is never offered.
  const cityOptions = React.useMemo(() => {
    const count = new Map<string, number>()
    for (const dealer of dealers) {
      if (brand && !brandsOf(dealer).includes(brand)) continue
      count.set(dealer.address.city, (count.get(dealer.address.city) ?? 0) + 1)
    }
    return [...count.entries()].sort((a, b) => a[0].localeCompare(b[0]))
  }, [dealers, brand])

  const brandOptions = React.useMemo(() => {
    const count = new Map<string, number>()
    for (const dealer of dealers) {
      if (city && dealer.address.city !== city) continue
      for (const name of brandsOf(dealer)) count.set(name, (count.get(name) ?? 0) + 1)
    }
    return [...count.entries()].sort((a, b) => a[0].localeCompare(b[0]))
  }, [dealers, city])

  // The visible groups: brand → its dealers in the chosen city.
  const groups = React.useMemo(() => {
    const byBrand = new Map<string, EVService[]>()
    for (const dealer of dealers) {
      if (city && dealer.address.city !== city) continue
      for (const name of brandsOf(dealer)) {
        if (brand && name !== brand) continue
        byBrand.set(name, [...(byBrand.get(name) ?? []), dealer])
      }
    }
    return [...byBrand.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([name, list]) => ({
        name,
        // Within a brand: by city, then name, so "See all" reads as a list.
        dealers: [...list].sort(
          (a, b) => a.address.city.localeCompare(b.address.city) || a.name.localeCompare(b.name),
        ),
      }))
  }, [dealers, city, brand])

  const shownDealers = new Set(groups.flatMap((group) => group.dealers.map((dealer) => dealer.id))).size
  const filtered = city !== ALL || brand !== ALL

  const toggle = (name: string) =>
    setOpen((current) => {
      const next = new Set(current)
      if (next.has(name)) next.delete(name)
      else next.add(name)
      return next
    })

  return (
    <div>
      {/* ── Filters ─────────────────────────────────────────────────── */}
      <div className="flex flex-col gap-3 rounded-[22px] border border-ink/10 bg-white p-3 sm:flex-row sm:items-center sm:p-3.5">
        {embedded ? null : (
          <ThemedSelect
            value={city}
            onChange={setCity}
            aria-label="City"
            className="h-12 w-full pl-5 sm:w-[240px]"
            options={[
              { value: ALL, label: `All cities (${cityOptions.length})` },
              ...cityOptions.map(([name, count]) => ({ value: name, label: `${name} (${count})` })),
            ]}
          />
        )}
        <ThemedSelect
          value={brand}
          onChange={setBrand}
          aria-label="Brand"
          className="h-12 w-full pl-5 sm:w-[240px]"
          options={[
            { value: ALL, label: `All brands (${brandOptions.length})` },
            ...brandOptions.map(([name, count]) => ({ value: name, label: `${name} (${count})` })),
          ]}
        />
        <p aria-live="polite" className="px-2 text-[14px] text-muted sm:ml-auto">
          <span className="font-mono font-semibold text-ink">{shownDealers}</span>{' '}
          {shownDealers === 1 ? 'dealer' : 'dealers'}
          {city ? ` in ${city}` : ''}
          {filtered ? (
            <>
              {' · '}
              <button
                type="button"
                onClick={() => {
                  setCity(ALL)
                  setBrand(ALL)
                }}
                className="font-semibold text-ink underline underline-offset-[3px] hover:decoration-volt-ink"
              >
                Clear filters
              </button>
            </>
          ) : null}
        </p>
      </div>

      {/* ── Quick jump between brands ──────────────────────────────── */}
      {!brand && groups.length > 1 ? (
        // One scrolling row on a phone, where nineteen wrapped chips pushed the
        // first dealer a screen down; wrapped from sm up.
        <nav
          aria-label="Jump to a brand"
          className="-mx-1 mt-4 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none] sm:flex-wrap sm:overflow-visible [&::-webkit-scrollbar]:hidden"
        >
          {groups.map((group) => (
            <a
              key={group.name}
              href={`#dealers-${group.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-ink/10 bg-white px-3.5 text-[13px] font-semibold text-ink transition-colors hover:border-ink/30"
            >
              {group.name}
              <span className="font-mono text-[11.5px] font-medium text-muted">{group.dealers.length}</span>
            </a>
          ))}
        </nav>
      ) : null}

      {/* ── One section per brand ──────────────────────────────────── */}
      {groups.length === 0 ? (
        <p className="mt-8 rounded-[22px] border-[1.5px] border-dashed border-ink/15 bg-paper px-6 py-12 text-center text-[15px] text-muted">
          No dealers match these filters.
        </p>
      ) : (
        <div className="mt-8 grid gap-[clamp(36px,4vw,56px)]">
          {groups.map((group) => {
            const expanded = open.has(group.name) || brand === group.name
            const visible = expanded ? group.dealers : group.dealers.slice(0, PREVIEW)
            const cities = new Set(group.dealers.map((dealer) => dealer.address.city)).size
            const hidden = group.dealers.length - PREVIEW
            const anchor = `dealers-${group.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`
            return (
              <section key={group.name} id={anchor} aria-labelledby={`${anchor}-title`} className="scroll-mt-[calc(var(--nav-h)+24px)]">
                <header className="mb-4 flex flex-wrap items-end justify-between gap-x-4 gap-y-1 border-b border-ink/10 pb-3">
                  <h2 id={`${anchor}-title`} className="font-display text-[clamp(26px,2.6vw,34px)] leading-[1.05] text-ink">
                    {group.name}
                  </h2>
                  <p className="text-[14px] text-muted">
                    <span className="font-mono font-semibold text-ink">{group.dealers.length}</span>{' '}
                    {group.dealers.length === 1 ? 'dealer' : 'dealers'}
                    {city || oneCity ? '' : ` in ${cities} ${cities === 1 ? 'city' : 'cities'}`}
                  </p>
                </header>

                <div className="grid items-stretch gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {visible.map((dealer) => (
                    <DealerCard key={`${group.name}-${dealer.id}`} dealer={dealer} showCity={!city && !oneCity} />
                  ))}
                </div>

                {hidden > 0 && brand !== group.name ? (
                  <div className="mt-4 flex justify-center">
                    <button
                      type="button"
                      aria-expanded={expanded}
                      aria-controls={anchor}
                      onClick={() => toggle(group.name)}
                      className={btnClass('ghost', 'sm')}
                    >
                      {expanded ? `Show fewer ${group.name} dealers` : `See all ${group.dealers.length} ${group.name} dealers`}
                    </button>
                  </div>
                ) : null}
              </section>
            )
          })}
        </div>
      )}
    </div>
  )
}
