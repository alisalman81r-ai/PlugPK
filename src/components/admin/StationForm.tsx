// src/components/admin/StationForm.tsx
'use client'

import { Loader2 } from '@/components/ui/icons'
import { useRouter } from 'next/navigation'
import * as React from 'react'

import { AMENITY_LABEL, AMENITY_TYPES } from '@/lib/amenities'
import { CONNECTOR_TYPES, cityOptions } from '@/lib/constants'
import type { DayHours, OperatingHours, Station, StationStatus, VenueType } from '@/lib/types'
import { cn } from '@/lib/utils'

import { useAdminToast } from './AdminToast'
import { FGRID, FieldSelect, Fld, FORM_ACTS, FORM_COL, FormCard, FormError, IN, Ico, PANEL, TEXTAREA, btnClass } from './network-kit'
import { runAction } from './run-action'
import { useUnsavedChanges } from './useUnsavedChanges'
import { VerifiedControl } from './VerifiedControl'

export interface StationFormProps {
  /** Undefined means create. */
  station?: Station
  /** Who last checked it, for the Verified control; not on the public Station. */
  verifiedBy?: string | null
  action: (form: FormData) => Promise<{ ok: boolean; message?: string; id?: string }>
}

const STATUSES: { value: StationStatus; label: string }[] = [
  { value: 'available', label: 'Available' },
  { value: 'limited', label: 'Limited' },
  { value: 'offline', label: 'Offline' },
  { value: 'unknown', label: 'Unknown' },
  { value: 'coming-soon', label: 'Coming soon' },
]

/**
 * Where the charger sits. Labels are written out because the stored values are
 * slugs, and `service-center` in a dropdown reads like a bug.
 *
 * `other` is offered last and deliberately: choosing it is a real answer for a
 * forecourt or a roadside bay, and the alternative — forcing one of the seven
 * — would fill the column with venues nobody meant.
 */
const VENUES: { value: VenueType; label: string }[] = [
  { value: 'standalone', label: 'Standalone charging site' },
  { value: 'hotel', label: 'Hotel' },
  { value: 'restaurant', label: 'Restaurant' },
  { value: 'mall', label: 'Mall' },
  { value: 'office', label: 'Office' },
  { value: 'dealership', label: 'Dealership' },
  { value: 'service-center', label: 'Service centre' },
  { value: 'home', label: 'Home' },
  { value: 'other', label: 'Other / not set' },
]

const DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'] as const
type Day = (typeof DAYS)[number]
type HoursMode = 'unknown' | '24h' | 'custom'

/** The stored hours as the form's starting state. `{}` means not known. */
function initialHours(hours: OperatingHours | undefined): { mode: HoursMode; days: Record<Day, DayHours> } {
  const fallback: DayHours = { open: '09:00', close: '21:00', isClosed: false }
  const has = Boolean(hours && DAYS.some((day) => hours[day]))
  const days = Object.fromEntries(
    DAYS.map((day) => {
      const stored = has ? hours![day] : undefined
      return [day, stored ? { open: stored.isClosed ? fallback.open : stored.open, close: stored.isClosed ? fallback.close : stored.close, isClosed: stored.isClosed } : fallback]
    }),
  ) as Record<Day, DayHours>
  if (!has) return { mode: 'unknown', days }
  return { mode: hours!.is24Hours ? '24h' : 'custom', days }
}

export function StationForm({ station, verifiedBy, action }: StationFormProps) {
  const router = useRouter()
  const toast = useAdminToast()
  const [isPending, startTransition] = React.useTransition()
  const [error, setError] = React.useState<string | null>(null)
  const formRef = React.useRef<HTMLFormElement>(null)
  const { markClean, confirmLeave } = useUnsavedChanges(formRef)

  // Chargers for a new station, saved with it. An existing station's chargers
  // are listed and edited in the Chargers section of its page.
  type NewCharger = { type: string; kw: string; ports: string }
  const blankCharger = (): NewCharger => ({ type: CONNECTOR_TYPES[0] ?? '', kw: '', ports: '1' })
  const [chargers, setChargers] = React.useState<NewCharger[]>(() => [blankCharger()])
  const updateCharger = (index: number, patch: Partial<NewCharger>) =>
    setChargers((list) => list.map((charger, i) => (i === index ? { ...charger, ...patch } : charger)))

  const [hours] = React.useState(() => initialHours(station?.operatingHours))
  const [hoursMode, setHoursMode] = React.useState<HoursMode>(hours.mode)
  const [days, setDays] = React.useState(hours.days)
  const updateDay = (day: Day, patch: Partial<DayHours>) => setDays((week) => ({ ...week, [day]: { ...week[day], ...patch } }))
  const ticked = new Set((station?.amenities ?? []).filter((amenity) => amenity.available).map((amenity) => amenity.type))

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    setError(null)

    startTransition(async () => {
      const result = await runAction(() => action(form))
      if (result.ok) {
        markClean()
        toast.success(result.message ?? 'Saved.')
        // A new station has no chargers yet: open it at the Chargers section
        // so they can be added straight away.
        router.push('id' in result && result.id ? `/admin/stations/${result.id}#station-chargers` : '/admin/stations')
        // Refresh so the list reflects the write immediately rather than
        // showing the router's cached copy of the previous page.
        router.refresh()
      } else {
        setError(result.message ?? 'Could not save.')
      }
    })
  }

  return (
    <form ref={formRef} onSubmit={handleSubmit} className={FORM_COL}>
      {/* First on the page: the one setting that puts a public claim on the station. */}
      <VerifiedControl
        isVerified={station?.isVerified ?? false}
        verifiedAt={station?.verifiedAt}
        verifiedBy={verifiedBy}
        saveLabel={station ? 'Save changes' : 'Create station'}
      />

      <FormCard title="Identity" sub="How the station is named and filed on the map.">
        <div className={FGRID}>
          <Fld label="Name" htmlFor="name" required full>
            <input id="name" name="name" required defaultValue={station?.name} className={IN} />
          </Fld>

          <Fld label="URL slug" htmlFor="slug" hint="Leave blank to generate from the name and city." optional full>
            <input
              id="slug"
              name="slug"
              defaultValue={station?.slug}
              placeholder="mall-road-ev-hub-lahore"
              className={cn(IN, 'font-mono text-[15px]')}
            />
          </Fld>

          <Fld label="Description" htmlFor="description" optional full>
            <textarea id="description" name="description" rows={3} defaultValue={station?.description} className={TEXTAREA} />
          </Fld>

          <Fld label="Network" htmlFor="network" optional>
            <input id="network" name="network" defaultValue={station?.network} className={IN} />
          </Fld>

          <Fld label="Venue" htmlFor="venueType">
            <FieldSelect id="venueType" name="venueType" defaultValue={station?.venueType ?? 'other'}>
              {VENUES.map((venue) => (
                <option key={venue.value} value={venue.value}>
                  {venue.label}
                </option>
              ))}
            </FieldSelect>
          </Fld>

          <Fld label="Status" htmlFor="status" hint="Whether drivers are told they can charge here.">
            <FieldSelect id="status" name="status" defaultValue={station?.status ?? 'available'}>
              {STATUSES.map((status) => (
                <option key={status.value} value={status.value}>
                  {status.label}
                </option>
              ))}
            </FieldSelect>
          </Fld>
        </div>
      </FormCard>

      <FormCard title="Location" sub="The pin drivers navigate to, and the address under it." i={1}>
        <div className={FGRID}>
          <Fld label="Street" htmlFor="street" optional full>
            <input id="street" name="street" defaultValue={station?.address.street} className={IN} />
          </Fld>

          <Fld label="Area" htmlFor="area" optional>
            <input id="area" name="area" defaultValue={station?.address.area} className={IN} />
          </Fld>

          <Fld label="City" htmlFor="city" required>
            <FieldSelect
              id="city"
              name="city"
              required
              // No default. With 130-odd options, pre-selecting the alphabetically
              // first one files every hurried entry under Abbottabad; an empty
              // required option makes the browser stop and ask instead.
              defaultValue={station?.address.city ?? ''}
            >
              <option value="" disabled>
                Select a city
              </option>
              {cityOptions(station?.address.city).map((city) => (
                <option key={city} value={city}>
                  {city}
                </option>
              ))}
            </FieldSelect>
          </Fld>

          <Fld label="Province" htmlFor="province" optional>
            <input id="province" name="province" defaultValue={station?.address.province} className={IN} />
          </Fld>

          <Fld label="Country" htmlFor="country" optional>
            <input id="country" name="country" defaultValue={station?.address.country ?? 'Pakistan'} className={IN} />
          </Fld>

          <Fld label="Latitude" htmlFor="lat" required hint="Decimal degrees inside Pakistan, e.g. 31.5497">
            <input
              id="lat"
              name="lat"
              type="number"
              step="any"
              required
              defaultValue={station?.coordinates.lat}
              className={cn(IN, 'font-mono')}
            />
          </Fld>

          <Fld label="Longitude" htmlFor="lng" required hint="Decimal degrees, e.g. 74.3436">
            <input
              id="lng"
              name="lng"
              type="number"
              step="any"
              required
              defaultValue={station?.coordinates.lng}
              className={cn(IN, 'font-mono')}
            />
          </Fld>
        </div>
      </FormCard>

      <FormCard title="Contact and presentation" sub="What the public station page shows beside the map." i={2}>
        <div className={FGRID}>
          <Fld label="Phone" htmlFor="phone" optional>
            <input id="phone" name="phone" defaultValue={station?.phone} className={IN} />
          </Fld>

          <Fld label="Website" htmlFor="website" optional>
            <input id="website" name="website" defaultValue={station?.website} className={IN} />
          </Fld>

          {/* Photos and the cover are managed in the Photos card below, with
              uploads, not typed in here as a path. */}

          {/* No rating field. It was typed in by hand, which put a score on
              the public page that no driver had given; ratings now come from
              the reviews themselves. */}

        </div>
      </FormCard>

      <FormCard title="Opening hours" sub="Shown on the station page and used for the open / closed badge on the map." i={3}>
        <div className="mt-[22px] flex flex-wrap gap-2" role="radiogroup" aria-label="Opening hours">
          {(
            [
              ['unknown', 'Not known'],
              ['24h', 'Open 24 hours'],
              ['custom', 'Set times per day'],
            ] as [HoursMode, string][]
          ).map(([value, label]) => (
            <label
              key={value}
              className={cn(
                'cursor-pointer rounded-full border-[1.5px] px-4 py-2 text-sm font-medium transition-colors',
                hoursMode === value ? 'border-ink bg-ink text-white' : 'border-ink/[.12] bg-white text-ink hover:border-ink/30',
              )}
            >
              <input type="radio" name="hoursMode" value={value} checked={hoursMode === value} onChange={() => setHoursMode(value)} className="sr-only" />
              {label}
            </label>
          ))}
        </div>
        {hoursMode === 'custom' ? (
          <ul className="m-0 mt-4 grid list-none gap-2 p-0">
            {DAYS.map((day) => {
              const entry = days[day]
              const label = day[0]!.toUpperCase() + day.slice(1)
              return (
                <li key={day} className={cn(PANEL, 'flex flex-wrap items-center gap-3 px-4 py-3')}>
                  <span className="w-28 font-medium text-ink">{label}</span>
                  <input
                    type="time"
                    name={`hours-${day}-open`}
                    value={entry.open}
                    disabled={entry.isClosed}
                    onChange={(event) => updateDay(day, { open: event.target.value })}
                    aria-label={`${label} opens`}
                    className={cn(IN, 'w-44 font-mono disabled:opacity-40')}
                  />
                  <span className="text-muted">to</span>
                  <input
                    type="time"
                    name={`hours-${day}-close`}
                    value={entry.close}
                    disabled={entry.isClosed}
                    onChange={(event) => updateDay(day, { close: event.target.value })}
                    aria-label={`${label} closes`}
                    className={cn(IN, 'w-44 font-mono disabled:opacity-40')}
                  />
                  <label className="ml-auto flex cursor-pointer items-center gap-2 text-sm text-muted">
                    <input
                      type="checkbox"
                      name={`hours-${day}-closed`}
                      checked={entry.isClosed}
                      onChange={(event) => updateDay(day, { isClosed: event.target.checked })}
                      className="h-4 w-4 accent-ink"
                    />
                    Closed
                  </label>
                </li>
              )
            })}
          </ul>
        ) : null}
        <p className="m-0 mt-3 text-[13px] text-muted">
          {hoursMode === 'unknown'
            ? 'The station page shows no hours rather than guessing.'
            : hoursMode === '24h'
              ? 'Shown as open 24 hours, every day.'
              : 'A closing time earlier than the opening time runs past midnight.'}
        </p>
      </FormCard>

      <FormCard title="Amenities" sub="What a driver finds at or beside the charger. Shown on the station page and used by the map's amenity filter." i={4}>
        <div className="mt-[22px] flex flex-wrap gap-2.5">
          {AMENITY_TYPES.map((type) => (
            <label key={type} className={cn(PANEL, 'flex cursor-pointer items-center gap-2.5 px-4 py-2.5 text-sm font-medium text-ink')}>
              <input type="checkbox" name="amenities" value={type} defaultChecked={ticked.has(type)} className="h-4 w-4 accent-ink" />
              {AMENITY_LABEL[type]}
            </label>
          ))}
        </div>
      </FormCard>

      {station ? null : (
        <FormCard
          title="Chargers"
          sub="Connector type, peak power and ports for each charger here. Leave kW empty if it has not been published."
          i={5}
          action={
            <button type="button" onClick={() => setChargers((list) => [...list, blankCharger()])} className={btnClass('line', 'sm')}>
              <Ico name="plus" />
              Add charger
            </button>
          }
        >
          {chargers.length === 0 ? (
            <div className="mt-[22px] rounded-2xl border-[1.5px] border-dashed border-ink/15 bg-paper px-4 py-7 text-center text-sm text-muted">
              No chargers yet. You can also add them later from the station&rsquo;s page.
            </div>
          ) : (
            <ul className="m-0 mt-[22px] grid list-none gap-3 p-0">
              {chargers.map((charger, index) => (
                <li key={index} className={cn(PANEL, 'flex flex-wrap items-end gap-3 p-3.5')}>
                  <input type="hidden" name="chargerType" value={charger.type} />
                  <input type="hidden" name="chargerKw" value={charger.kw} />
                  <input type="hidden" name="chargerPorts" value={charger.ports} />
                  <span className="mr-1 grid h-[52px] place-items-center self-end font-display text-lg text-ink">{index + 1}</span>
                  <span className="grid min-w-[9rem] flex-1 gap-2">
                    <span className="text-[13px] font-medium text-muted">Connector</span>
                    <FieldSelect
                      value={charger.type}
                      onChange={(event) => updateCharger(index, { type: event.target.value })}
                      aria-label={`Charger ${index + 1} connector type`}
                    >
                      {CONNECTOR_TYPES.map((type) => (
                        <option key={type} value={type}>
                          {type}
                        </option>
                      ))}
                    </FieldSelect>
                  </span>
                  <span className="grid w-28 gap-2">
                    <span className="text-[13px] font-medium text-muted">Peak kW</span>
                    <input
                      type="number"
                      min={0}
                      max={1000}
                      step="any"
                      inputMode="decimal"
                      placeholder="e.g. 60"
                      value={charger.kw}
                      onChange={(event) => updateCharger(index, { kw: event.target.value })}
                      aria-label={`Charger ${index + 1} peak power in kW`}
                      className={cn(IN, 'font-mono')}
                    />
                  </span>
                  <span className="grid w-24 gap-2">
                    <span className="text-[13px] font-medium text-muted">Ports</span>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      inputMode="numeric"
                      value={charger.ports}
                      onChange={(event) => updateCharger(index, { ports: event.target.value })}
                      aria-label={`Charger ${index + 1} port count`}
                      className={cn(IN, 'font-mono')}
                    />
                  </span>
                  <button
                    type="button"
                    onClick={() => setChargers((list) => list.filter((_, i) => i !== index))}
                    aria-label={`Remove charger ${index + 1}`}
                    className="grid h-[52px] w-[52px] shrink-0 place-items-center rounded-[14px] border-[1.5px] border-ink/[.09] bg-white text-muted transition-colors duration-200 hover:border-[#e2a48c] hover:bg-[rgba(255,90,31,.08)] hover:text-[#b23b0d] [&_svg]:h-[18px] [&_svg]:w-[18px]"
                  >
                    <Ico name="trash" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </FormCard>
      )}

      {error ? <FormError>{error}</FormError> : null}

      <div className={FORM_ACTS}>
        <button type="submit" disabled={isPending} className={btnClass('ink')}>
          {isPending ? <Loader2 size={18} className="animate-spin" aria-hidden="true" /> : <Ico name="check" />}
          {station ? 'Save changes' : 'Create station'}
        </button>
        <button
          type="button"
          onClick={() => {
            if (confirmLeave()) router.push('/admin/stations')
          }}
          className={btnClass('line')}
        >
          Cancel
        </button>
      </div>

      {/* Connectors are edited on their own, not through this form — a station
          write should never silently rewrite port counts. */}
      {station ? (
        <p className="m-0 text-sm text-muted">
          This station has {station.connectors.length} connector
          {station.connectors.length === 1 ? '' : 's'} and {station.reviewCount} review
          {station.reviewCount === 1 ? '' : 's'}. Deleting the station removes both, and any member bookmarks of it.
        </p>
      ) : null}
    </form>
  )
}
