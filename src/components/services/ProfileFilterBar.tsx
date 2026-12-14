// src/components/services/ProfileFilterBar.tsx
'use client'

import { ThemedSelect } from '@/components/ui/ThemedSelect'
import { type PowerBand, type ProfileFilters, providerTypeLabel } from '@/lib/service-profile'
import type { EVService } from '@/lib/types'
import { cn } from '@/lib/utils'

/**
 * The extra filters for the researched sections — EV Charger Installers &
 * Suppliers and EV Roadside Assistance. Shown under the main toolbar only
 * when one of those tabs is open.
 *
 * The options come from the listings themselves, so a filter never offers a
 * value no provider has (an empty "Connector: NACS" result helps no one).
 */
export function ProfileFilterBar({
  services,
  roadside,
  value,
  onChange,
}: {
  /** The listings in the open section, before these filters. */
  services: EVService[]
  roadside: boolean
  value: ProfileFilters
  onChange: (next: ProfileFilters) => void
}) {
  const uniq = (list: string[]) => [...new Set(list.filter(Boolean))].sort((a, b) => a.localeCompare(b))
  const provinces = uniq(services.map((s) => s.address.province))
  const types = uniq(services.flatMap((s) => s.profile?.providerTypes ?? []))
  const chargerTypes = uniq(services.flatMap((s) => s.profile?.chargerTypes ?? []))
  const set = <K extends keyof ProfileFilters>(key: K, next: ProfileFilters[K]) => onChange({ ...value, [key]: next })

  const toggle = (on: boolean, label: string, key: 'evCompatible' | 'open247') => (
    <button
      type="button"
      aria-pressed={on}
      onClick={() => set(key, !on)}
      className={cn(
        'inline-flex h-11 items-center rounded-full border-[1.5px] px-[18px] text-sm font-medium transition-colors duration-200 focus-visible:outline-none focus-visible:shadow-focus',
        on ? 'border-ink bg-ink text-white' : 'border-ink/10 bg-white text-ink hover:border-ink/30',
      )}
    >
      {label}
    </button>
  )

  return (
    <div role="group" aria-label="More filters" className="-mt-2 mb-[26px] grid grid-cols-2 items-center gap-2.5 sm:flex sm:flex-wrap">
      {provinces.length > 1 ? (
        <ThemedSelect
          value={value.province}
          onChange={(v) => set('province', v)}
          aria-label="Filter by province"
          wrapperClassName="w-full sm:w-auto"
          options={[{ value: 'all', label: 'All provinces' }, ...provinces.map((p) => ({ value: p, label: p }))]}
        />
      ) : null}

      {types.length > 1 ? (
        <ThemedSelect
          value={value.providerType}
          onChange={(v) => set('providerType', v)}
          aria-label="Filter by service type"
          wrapperClassName="w-full sm:w-auto"
          options={[{ value: 'all', label: 'All service types' }, ...types.map((t) => ({ value: t, label: providerTypeLabel(t) }))]}
        />
      ) : null}

      {!roadside && chargerTypes.length ? (
        <>
          <ThemedSelect
            value={value.chargerType}
            onChange={(v) => set('chargerType', v)}
            aria-label="Filter by charger type"
            wrapperClassName="w-full sm:w-auto"
            options={[
              { value: 'all', label: 'AC, DC & portable' },
              ...chargerTypes.map((t) => ({ value: t, label: t === 'Portable' ? 'Portable' : `${t} chargers` })),
            ]}
          />
          <ThemedSelect
            value={value.power}
            onChange={(v) => set('power', v as PowerBand)}
            aria-label="Filter by charger power"
            wrapperClassName="w-full sm:w-auto"
            options={[
              { value: 'all', label: 'Any power' },
              { value: 'upto-7', label: 'Up to 7.4 kW' },
              { value: '7-22', label: '7–22 kW' },
              { value: 'over-22', label: 'Over 22 kW' },
            ]}
          />
          <ThemedSelect
            value={value.install}
            onChange={(v) => set('install', v as ProfileFilters['install'])}
            aria-label="Filter by installation"
            wrapperClassName="w-full sm:w-auto"
            options={[
              { value: 'all', label: 'Home or commercial' },
              { value: 'home', label: 'Home installation' },
              { value: 'commercial', label: 'Commercial installation' },
            ]}
          />
        </>
      ) : null}

      {roadside ? toggle(value.evCompatible, 'EV-compatible confirmed', 'evCompatible') : null}
      {toggle(value.open247, '24/7', 'open247')}
    </div>
  )
}
