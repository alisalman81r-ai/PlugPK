// src/components/tools/MyCarHint.tsx
'use client'

import { Car, Check } from '@/components/ui/icons'
import Link from 'next/link'

import type { MyCar } from '@/hooks/useMyCar'
import { cn } from '@/lib/utils'

/**
 * Says where a pre-selected car came from, so it never reads as the site
 * guessing: "Your car · from your garage". When the driver has picked a
 * different car, offers theirs back in one tap. Renders nothing for a driver
 * with no car in their garage.
 */
export function MyCarHint({
  car,
  selected,
  onUse,
  tone = 'light',
}: {
  car: MyCar | null | undefined
  /** The slug currently chosen in the tool. */
  selected: string
  onUse: (slug: string) => void
  /** dark: for the map pages' black glass panels. */
  tone?: 'light' | 'dark'
}) {
  const dark = tone === 'dark'
  if (!car) return null

  if (selected === car.slug) {
    return (
      <p className={cn('flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[13px]', dark ? 'text-white/55' : 'text-muted')}>
        <Check size={13} className={cn('shrink-0', dark ? 'text-volt' : 'text-[#157A45]')} aria-hidden="true" />
        <span>
          Your car, from{' '}
          <Link
            href="/dashboard/vehicles"
            className={cn(
              'font-semibold underline underline-offset-[3px]',
              dark ? 'text-white decoration-volt/50 hover:decoration-volt' : 'text-ink decoration-volt-ink/50 hover:decoration-ink',
            )}
          >
            your garage
          </Link>
        </span>
      </p>
    )
  }

  return (
    <button
      type="button"
      onClick={() => onUse(car.slug)}
      className={cn(
        'inline-flex min-h-8 items-center gap-1.5 rounded-full border px-3 text-[13px] font-semibold transition-colors',
        dark
          ? 'border-volt/50 bg-volt/[0.12] text-volt hover:bg-volt hover:text-ink'
          : 'border-volt-edge bg-volt-tint text-volt-ink hover:border-ink hover:bg-ink hover:text-volt',
      )}
    >
      <Car size={13} aria-hidden="true" />
      Use my car · {car.name}
    </button>
  )
}
