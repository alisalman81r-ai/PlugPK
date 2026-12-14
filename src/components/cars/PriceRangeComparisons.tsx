// src/components/cars/PriceRangeComparisons.tsx
import Image from 'next/image'
import Link from 'next/link'

import { Eyebrow, H2_CLASS, Hl } from '@/components/v2/ui'
import type { Car, CarCategory } from '@/data/cars'
import { brandBeforeModel, formatPkr } from '@/lib/cars'
import { cn } from '@/lib/utils'

/**
 * "Comparisons in this price range": ready-made head-to-heads among cars priced
 * like this one, each a card with the two cars side by side, their prices, and
 * a link straight to the comparison. Sits under the similar cars on a car page.
 */

const CATEGORY_LABEL: Record<CarCategory, string> = {
  EV: 'Electric cars',
  PHEV: 'Plug-in hybrids',
  REEV: 'Range-extenders',
  Hybrid: 'Hybrids',
}
const CATEGORY_SHORT: Record<CarCategory, string> = {
  EV: 'Electric',
  PHEV: 'Plug-in',
  REEV: 'Range-extender',
  Hybrid: 'Hybrid',
}

/** "BYD Atto 3", or "MG4" where the model already carries the brand. */
const shortName = (car: Car) => [brandBeforeModel(car), car.model].filter(Boolean).join(' ')
/** "89.9 Lakh", "1.43 Cr": the starting price without the currency prefix. */
const shortPrice = (car: Car) => formatPkr(car.price.min).replace(/^PKR\s*/, '')

/** `fromId`: the car page these sit on, so the comparison can link back to it. */
export function PriceRangeComparisons({ pairs, fromId }: { pairs: [Car, Car][]; fromId?: string }) {
  if (pairs.length === 0) return null
  return (
    <div>
      <div className="mb-8">
        <Eyebrow>Head to head</Eyebrow>
        <h2 data-split="" className={cn(H2_CLASS, 'text-ink')}>
          Comparisons in this <Hl>price range</Hl>
        </h2>
        <p className="mt-3 max-w-[46rem] text-[15px] leading-[1.6] text-muted">
          Cars priced close to this one, two at a time. Open any pair to see every figure side by side.
        </p>
      </div>

      <ul className="grid gap-3 sm:grid-cols-2 sm:gap-[clamp(14px,1.6vw,22px)] lg:grid-cols-3">
        {pairs.map(([a, b]) => {
          const label =
            a.category === b.category
              ? CATEGORY_LABEL[a.category]
              : `${CATEGORY_SHORT[a.category]} vs ${CATEGORY_SHORT[b.category]}`
          const href = `/cars/compare?ids=${[a.id, b.id].map(encodeURIComponent).join(',')}${fromId ? `&from=${encodeURIComponent(fromId)}` : ''}`
          return (
            <li key={`${a.id}-${b.id}`}>
              <Link
                href={href}
                className="group flex h-full flex-col rounded-[28px] bg-stone/70 p-5 transition-colors duration-300 hover:bg-stone sm:p-6"
              >
                <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">{label}</p>

                <div className="mt-4 grid grid-cols-2 gap-2.5">
                  {[a, b].map((car) => (
                    <span key={car.id} className="relative block aspect-[4/3] overflow-hidden rounded-2xl bg-white">
                      {car.image ? (
                        <Image
                          src={car.image}
                          alt={shortName(car)}
                          fill
                          sizes="(min-width: 1024px) 180px, (min-width: 640px) 40vw, 45vw"
                          className="object-contain p-2 transition-transform duration-500 ease-out group-hover:scale-[1.04]"
                        />
                      ) : null}
                    </span>
                  ))}
                </div>

                <dl className="mt-5">
                  {[a, b].map((car, index) => (
                    <div
                      key={car.id}
                      className={cn('flex items-baseline justify-between gap-4 py-3', index > 0 && 'border-t border-ink/10')}
                    >
                      <dt className="min-w-0 truncate text-[15px] font-semibold text-ink">{shortName(car)}</dt>
                      <dd className="shrink-0 font-mono text-[14px] tabular-nums text-muted">{shortPrice(car)}</dd>
                    </div>
                  ))}
                </dl>

                <span className="mt-auto inline-flex items-center gap-1.5 pt-3 text-[15px] font-semibold text-volt-ink">
                  Compare these
                  <span aria-hidden="true" className="transition-transform duration-300 group-hover:translate-x-1">
                    →
                  </span>
                </span>
              </Link>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
