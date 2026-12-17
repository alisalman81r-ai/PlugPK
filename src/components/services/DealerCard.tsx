// src/components/services/DealerCard.tsx
'use client'

import Link from 'next/link'

import { CARD } from '@/components/v2/ui'
import { BRAND_DEALER_LINKS } from '@/data/brand-dealer-links'
import type { EVService } from '@/lib/types'
import { cn } from '@/lib/utils'

/**
 * A dealership, compact: name, address, phone and the three things a buyer
 * does next — get directions, call, read more.
 *
 * Used by "Where to buy" on a car page and by the dealership directory. Dealer
 * listings carry no photographs, so the general ServiceCard's photo panel would
 * be an empty grey box on every one of them.
 */

/** Inside Pakistan, i.e. a real pin rather than the 0,0 used for "not set". */
function hasPin(dealer: EVService): boolean {
  const { lat, lng } = dealer.coordinates
  return lat >= 23 && lat <= 37.5 && lng >= 60.5 && lng <= 78
}

/** The dealer's published pin, or else a Google Maps search for its name and address — never a guessed point. */
export function directionsHref(dealer: EVService): string {
  if (hasPin(dealer)) {
    return `https://www.google.com/maps/dir/?api=1&destination=${dealer.coordinates.lat},${dealer.coordinates.lng}`
  }
  const query = [dealer.name, dealer.address.street, dealer.address.area, dealer.address.city, 'Pakistan']
    .filter((part) => part && part.trim())
    .join(', ')
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`
}

/** Only http(s) links leave the site. */
function safeWebsite(url: string | undefined): string | null {
  if (!url) return null
  try {
    const parsed = new URL(url)
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.toString() : null
  } catch {
    return null
  }
}

const PILL = 'inline-flex h-9 items-center rounded-full px-4 text-[13.5px] font-semibold transition-colors duration-200'

export interface DealerCardProps {
  dealer: EVService
  showCity?: boolean
}

/**
 * The official website of each brand the dealer sells, for the card's
 * "MG website ↗" button: read from the dealer's own brands, so every card that
 * shows an MG dealer — car page, services, dealership directory — links MG's
 * site, and a BMW-and-MINI showroom links both.
 */
function brandSites(dealer: EVService): { brand: string; url: string }[] {
  return (dealer.brands ?? '')
    .split(',')
    .map((brand) => brand.trim())
    .filter((brand) => BRAND_DEALER_LINKS[brand])
    .map((brand) => ({ brand: brand.replace(/\s*\(.*\)$/, ''), url: BRAND_DEALER_LINKS[brand]!.site }))
}

/** Hostname without "www.", or null for a malformed URL. */
function hostOf(url: string): string | null {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return null
  }
}

export function DealerCard({ dealer, showCity = false }: DealerCardProps) {
  const brands = brandSites(dealer)
  // A dealer with no site of its own carries its brand's dealer-list page as
  // its website. Beside the brand's button that would be the same place twice,
  // so "Website" is kept only for a dealer's own domain.
  const ownSite = safeWebsite(dealer.website)
  const brandHosts = new Set(brands.map((link) => hostOf(link.url)))
  const website = ownSite && brandHosts.has(hostOf(ownSite)) ? null : ownSite
  const phone = dealer.phone?.trim()
  const street = [dealer.address.street, dealer.address.area].filter((part) => part && part.trim()).join(', ')
  // The hours recorded in the description by scripts/import-dealers.ts
  // ("Hours: …"; rows written before 17 December 2026 read "Hours as listed: …").
  const hours = dealer.description.match(/Hours(?: as listed)?: (.+?)\.(?: |$)/)?.[1] ?? null

  return (
    <article className={cn(CARD, 'flex flex-col px-5 py-5 sm:px-6')}>
      {showCity ? (
        <p className="mb-1.5 font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">
          {dealer.address.city}
        </p>
      ) : null}
      <h3 className="font-display text-[20px] leading-[1.15] text-ink">
        <Link href={`/services/dealership/${dealer.slug}`} className="hover:underline">
          {dealer.name}
        </Link>
      </h3>
      <p className="mt-1.5 text-[14px] leading-[1.5] text-muted">
        {/* The city is added only where the address does not already name it. */}
        {!street
          ? dealer.address.city
          : street.toLowerCase().includes(dealer.address.city.toLowerCase())
            ? street
            : `${street}, ${dealer.address.city}`}
      </p>
      {phone ? <p className="mt-1 font-mono text-[13px] text-ink/80">{phone}</p> : null}
      {hours ? <p className="mt-1 text-[13px] text-muted">{hours}</p> : null}
      <div className="mt-auto flex flex-wrap gap-2 pt-4">
        <a
          href={directionsHref(dealer)}
          target="_blank"
          rel="noopener noreferrer"
          className={cn(PILL, 'bg-volt text-ink hover:bg-volt/80')}
        >
          Get directions
        </a>
        {phone ? (
          <a
            href={`tel:${phone.replace(/[^\d+]/g, '')}`}
            aria-label={`Call ${dealer.name} on ${phone}`}
            className={cn(PILL, 'bg-chalk text-ink hover:bg-stone')}
          >
            Call now
          </a>
        ) : null}
        {website ? (
          <a
            href={website}
            target="_blank"
            rel="noopener noreferrer nofollow"
            className={cn(PILL, 'bg-chalk text-ink hover:bg-stone')}
          >
            Website
          </a>
        ) : null}
        {brands.map((link) => (
          <a
            key={link.brand}
            href={link.url}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Official ${link.brand} Pakistan website (opens in a new tab)`}
            className={cn(PILL, 'bg-chalk text-ink hover:bg-stone')}
          >
            {link.brand} website ↗
          </a>
        ))}
      </div>
    </article>
  )
}
