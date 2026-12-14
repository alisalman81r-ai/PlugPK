// src/components/cars/WhereToBuy.tsx
'use client'

import Link from 'next/link'
import * as React from 'react'

import { DealerCard } from '@/components/services/DealerCard'
import { Eyebrow, btnClass } from '@/components/v2/ui'
import { BRAND_DEALER_LINKS, brandPakistanName } from '@/data/brand-dealer-links'
import type { EVService } from '@/lib/types'
import { cn } from '@/lib/utils'

/**
 * "Dealerships" on a car's page: the brand's authorized dealers, a button per
 * city ("MG Dealers in Lahore"), and every dealer in the chosen city.
 *
 * Every dealer shown is a reviewed `dealership` service read from the brand's
 * own dealer list (its source is on the record and on the card). Where the
 * brand's own site and locator are known (src/data/brand-dealer-links.ts) they
 * are linked, with a plain note that plugpk is neither. A brand with no dealer
 * on record still gets the section, saying so, rather than it vanishing.
 */

export interface WhereToBuyProps {
  brand: string
  dealers: EVService[]
}

/** City buttons shown before "Show more cities". Two rows of four on a desktop. */
const CITY_PREVIEW = 8
/** Dealers shown in a city before "See more". */
const DEALER_PREVIEW = 3

export function WhereToBuy({ brand, dealers }: WhereToBuyProps) {
  // The city with the most dealers first (it opens selected), then A to Z.
  const cities = React.useMemo(() => {
    const count = new Map<string, number>()
    for (const dealer of dealers) count.set(dealer.address.city, (count.get(dealer.address.city) ?? 0) + 1)
    const ranked = [...count.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    const [first, ...rest] = ranked
    return first ? [first[0], ...rest.map(([city]) => city).sort((a, b) => a.localeCompare(b))] : []
  }, [dealers])

  const [city, setCity] = React.useState(cities[0] ?? '')
  const [allCities, setAllCities] = React.useState(false)
  // Three dealers per city to start with; the rest behind "See more".
  const [allDealers, setAllDealers] = React.useState(false)
  const chooseCity = (name: string) => {
    setCity(name)
    setAllDealers(false)
  }

  const links = BRAND_DEALER_LINKS[brand]

  // Collapsed, the chosen city stays visible even if it sits past the preview.
  const visibleCities = allCities
    ? cities
    : cities.slice(0, CITY_PREVIEW).concat(cities.indexOf(city) >= CITY_PREVIEW ? [city] : [])
  const shown = dealers
    .filter((dealer) => dealer.address.city === city)
    .sort((a, b) => a.name.localeCompare(b.name))

  return (
    <section className="min-w-0">
      <Eyebrow>Dealerships</Eyebrow>
      <h2 data-split="" className="font-display text-[clamp(30px,3.4vw,48px)] leading-[1.04] text-ink text-balance">
        Where to buy the {brand}
      </h2>

      {dealers.length > 0 ? (
        <>
          <p className="mt-3 max-w-[46rem] text-[15px] leading-[1.6] text-muted">
            {dealers.length} authorized {dealers.length === 1 ? 'dealer' : 'dealers'} across {cities.length}{' '}
            {cities.length === 1 ? 'city' : 'cities'} in Pakistan. Call ahead to check which models are in stock.
          </p>

          {cities.length > 1 ? (
            <div className="mt-7">
              <div role="tablist" aria-label={`${brand} dealers by city`} className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
                {visibleCities.map((name) => {
                  const on = name === city
                  return (
                    <button
                      key={name}
                      type="button"
                      role="tab"
                      aria-selected={on}
                      onClick={() => chooseCity(name)}
                      className={cn(
                        'min-h-12 rounded-2xl px-4 py-2.5 text-center text-[14px] font-semibold leading-tight transition-colors duration-200 focus-visible:outline-none focus-visible:shadow-focus',
                        on ? 'bg-ink text-white' : 'bg-white text-ink ring-1 ring-ink/10 hover:ring-ink/30',
                      )}
                    >
                      {brand} Dealers in {name}
                    </button>
                  )
                })}
              </div>
              {cities.length > CITY_PREVIEW ? (
                <button
                  type="button"
                  aria-expanded={allCities}
                  onClick={() => setAllCities((open) => !open)}
                  className="mt-2 flex min-h-12 w-full items-center justify-center rounded-2xl bg-white text-[14px] font-semibold text-ink ring-1 ring-ink/10 transition-colors hover:ring-ink/30 focus-visible:outline-none focus-visible:shadow-focus"
                >
                  {allCities ? 'Show fewer cities' : `Show more cities (${cities.length - CITY_PREVIEW})`}
                </button>
              ) : null}
            </div>
          ) : null}

          <div role="tabpanel" aria-label={`${brand} dealers in ${city}`} className="mt-5">
            <p className="mb-3 text-[14px] text-muted">
              <span className="font-mono font-semibold text-ink">{shown.length}</span>{' '}
              {shown.length === 1 ? 'dealer' : 'dealers'} in {city}
            </p>
            <div id="wtb-dealers" className="grid items-stretch gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {(allDealers ? shown : shown.slice(0, DEALER_PREVIEW)).map((dealer) => (
                <DealerCard key={dealer.id} dealer={dealer} />
              ))}
            </div>
            {shown.length > DEALER_PREVIEW ? (
              <div className="mt-4 flex justify-center">
                <button
                  type="button"
                  aria-expanded={allDealers}
                  aria-controls="wtb-dealers"
                  onClick={() => setAllDealers((open) => !open)}
                  className={btnClass('ghost', 'sm')}
                >
                  {allDealers
                    ? 'Show fewer'
                    : `See more ${brand} dealers in ${city} (${shown.length - DEALER_PREVIEW})`}
                </button>
              </div>
            ) : null}
          </div>
        </>
      ) : (
        <div className="mt-7 rounded-[22px] border-[1.5px] border-dashed border-ink/15 bg-paper px-6 py-10 text-center">
          <p className="font-display text-[22px] leading-[1.15] text-ink">No {brand} dealers listed yet.</p>
          <p className="mx-auto mt-2 max-w-[34rem] text-[15px] leading-[1.6] text-muted">
            We add a dealer only from the brand&rsquo;s own dealer list, and {brand}&rsquo;s is not on plugpk yet.
          </p>
          <Link
            href="/services/dealership"
            className="mt-5 inline-flex h-11 items-center rounded-full bg-ink px-5 text-[14px] font-semibold text-white transition-colors hover:bg-ink/85"
          >
            Browse all dealerships
          </Link>
        </div>
      )}

      {/* The brand's own site and locator: links out, never a claim to be either. */}
      {links ? (
        <div className="mt-6 flex flex-col gap-3 border-t border-ink/10 pt-5 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-[13px] leading-[1.5] text-muted">
            plugpk is an independent guide, not {brandPakistanName(brand)} or one of its dealers.
          </p>
          <div className="flex flex-wrap gap-2">
            <a href={links.site} target="_blank" rel="noopener noreferrer" className={btnClass('ghost', 'sm')}>
              Visit Official {brand} Website ↗
            </a>
            {links.locator ? (
              <a href={links.locator} target="_blank" rel="noopener noreferrer" className={btnClass('ghost', 'sm')}>
                Find on Official {brand} Dealer Locator ↗
              </a>
            ) : null}
          </div>
        </div>
      ) : null}
    </section>
  )
}
