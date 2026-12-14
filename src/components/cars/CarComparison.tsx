// src/components/cars/CarComparison.tsx
'use client'

import { Check, Link2, Plus, Trophy, X } from '@/components/ui/icons'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import * as React from 'react'

import { PhotoFrame } from '@/components/ui'
import { ThemedSelect } from '@/components/ui/ThemedSelect'
import { CARD, Tag, type TagTone, btnClass } from '@/components/v2/ui'
import type { Car, CarCategory } from '@/data/cars'
import { brandBeforeModel, carDisplayName, dcWindow, distinctVariant, formatPkr, formatSpan, reachesHundred, zeroToHundred } from '@/lib/cars'

import { CarPhoto, useCarEntrance } from './car-motion'
import { CAR_ENTRANCE_ITEM, CAR_HOVER, PHOTO_HOVER, STAGE, STAGE_HOVER } from './car-ui'
import { writeComparedIds } from './compare-selection'
import { cn } from '@/lib/utils'

/**
 * Two to four cars, analysed rather than merely listed.
 *
 * A comparison table on its own leaves the reading to the reader: fourteen rows
 * of numbers, and it is their job to work out which is bigger and whether the
 * gap matters. This does three things a plain table does not.
 *
 *   - A summary above the table, so the answer is visible before any scrolling:
 *     what each car costs, how far above the cheapest it sits, and how many of
 *     the measured rows it wins.
 *   - Bars behind the comparable figures, scaled to the largest value in that
 *     row. A 650 km range next to a 380 km one is a number; drawn, it is
 *     obviously most of a third further.
 *   - Rows grouped under headings, and an option to hide the ones where every
 *     car is identical — on a long table the differences are the whole point.
 *
 * Every judgement is bounded. "Best" and the win count only cover rows with a
 * direction that more than one car has a figure for, and never price, type,
 * connector or engine size: cheapest is not better without a budget, and a
 * larger engine in a plug-in hybrid is not an improvement. The footnote says so.
 *
 * Editable in place, through the URL. Removing a car and adding one are both
 * navigations, which keeps a comparison shareable and makes the back button
 * undo a change the way a reader expects.
 *
 * Drawn in the catalogue's language (landing-v2): white cards with a hairline
 * on the paper sheet, each car on the same lit stage as its catalogue card,
 * figures in JetBrains Mono. The pinned label column and header are opaque, so
 * the columns scrolling underneath never show through them.
 */

export interface CarComparisonProps {
  cars: Car[]
  /** Everything not already in the comparison, for the add control. */
  available: Car[]
  max: number
}

const CATEGORY_TONE: Record<CarCategory, TagTone> = {
  EV: 'ink',
  PHEV: 'amber',
  REEV: 'purple',
  Hybrid: 'green',
}

interface Row {
  label: string
  value: (car: Car) => string | null
  /** The comparable number behind the label, when there is one. */
  number?: (car: Car) => number | null
  better?: 'higher' | 'lower'
  /** Suffix for the bar's screen-reader description. */
  unit?: string
  /** Said in place of the "not published" dash when a figure cannot exist for this car. */
  note?: (car: Car) => string | null
}

/*
  Every row the detail page can show, in the order it shows them.

  ── Why this list grew from 13 rows to 34 ─────────────────────────────

  The table was built when the catalogue held fourteen columns per car and most
  of them were null, so thirteen rows was most of what there was to say. The
  rows now carry the full sheet — dimensions, real-world range, consumption,
  battery chemistry, warranty, distributor — and the comparison was still
  offering battery, range, charging, power and seats. Two cars could differ by
  400mm of wheelbase and 200 litres of boot and the page whose entire job is
  showing differences had no line for either.

  The labels, the units and the span formatting are deliberately identical to
  specGroups() in lib/cars.ts, which is what the detail page renders. A figure
  that reads "430–520 km (est.)" on one page and "430 km" on the other is a
  reader wondering which page is wrong.

  ── Where a bar and a BEST appear, and where they do not ──────────────

  Only on rows where more of something is unambiguously better than less of it.
  Power, range, torque and boot space qualify; a shorter 0-100 and a lower
  consumption qualify inverted. Dimensions do not — a longer car is not a better
  car, it is a longer car, and somebody comparing a hatchback against an SUV is
  choosing between them, not ranking them. Kerb weight is the same argument:
  lighter helps a 0-100 figure that already has its own row and hurts nothing
  the table measures.

  Price, powertrain, connector and engine size keep the exemption they already
  had, for the same reason.
*/
const GROUPS: Array<{ title: string; rows: Row[] }> = [
  {
    title: 'Basic information',
    rows: [
      { label: 'Pakistan price', value: (car) => car.price.display },
      { label: 'Powertrain', value: (car) => car.category },
      { label: 'Variant', value: (car) => car.variant?.trim() || null },
      { label: 'Model year', value: (car) => (car.modelYear ? String(car.modelYear) : null) },
      { label: 'Body type', value: (car) => car.bodyType?.trim() || null },
    ],
  },
  {
    title: 'Battery & range',
    rows: [
      {
        label: 'Battery',
        value: (car) => (car.batteryCapacity ? `${car.batteryCapacity} ${car.batteryUnit}` : null),
        number: (car) => car.batteryCapacity,
        better: 'higher',
        unit: 'kWh',
      },
      { label: 'Battery technology', value: (car) => car.batteryTech?.trim() || null },
      {
        label: 'Driving range',
        value: (car) => formatSpan(car.range, car.rangeMax, 'km'),
        number: (car) => car.range,
        better: 'higher',
        unit: 'km',
      },
      { label: 'Range standard', value: (car) => car.rangeStandard?.trim() || null },
      {
        label: 'Electric range',
        value: (car) => formatSpan(car.electricRange, car.electricRangeMax, 'km'),
        number: (car) => car.electricRange,
        better: 'higher',
        unit: 'km',
      },
      {
        label: 'Real-world range',
        value: (car) => formatSpan(car.realWorldRange, car.realWorldRangeMax, 'km (est.)'),
        number: (car) => car.realWorldRange ?? null,
        better: 'higher',
        unit: 'km',
      },
      {
        label: 'Energy consumption',
        value: (car) => formatSpan(car.consumption, car.consumptionMax, 'kWh/100 km (est.)'),
        number: (car) => car.consumption ?? null,
        better: 'lower',
        unit: 'kWh per 100 km',
      },
    ],
  },
  {
    title: 'Charging',
    rows: [
      {
        label: 'DC fast charging',
        value: (car) => (car.dcCharging ? `${car.dcCharging} ${car.dcChargingUnit}` : null),
        number: (car) => car.dcCharging,
        better: 'higher',
        unit: 'kW',
      },
      {
        label: 'DC charging time',
        value: (car) =>
          car.dcChargingMinutes === null || car.dcChargingMinutes === undefined
            ? null
            : `${car.dcChargingMinutes} min (${dcWindow(car)})`,
        // Only 10–80% times are ranked against each other: a 30–80% time is
        // a shorter charge, and would win against a car that charges faster.
        number: (car) => ((car.dcChargingFromPct ?? 10) === 10 ? (car.dcChargingMinutes ?? null) : null),
        better: 'lower',
        unit: 'minutes',
      },
      {
        label: 'AC charging',
        value: (car) => (car.acCharging ? `${car.acCharging} ${car.acChargingUnit}` : null),
        number: (car) => car.acCharging,
        better: 'higher',
        unit: 'kW',
      },
      {
        label: 'AC charging time',
        value: (car) =>
          car.acChargingHours === null || car.acChargingHours === undefined
            ? null
            : `${car.acChargingHours} h (0–100%)`,
        number: (car) => car.acChargingHours ?? null,
        better: 'lower',
        unit: 'hours',
      },
      {
        label: 'Connector',
        value: (car) => (car.connector?.length ? car.connector.join(', ') : null),
      },
    ],
  },
  {
    title: 'Performance',
    rows: [
      {
        label: 'Motor power',
        value: (car) =>
          car.motorPowerKw === null || car.motorPowerKw === undefined
            ? null
            : `${car.motorPowerKw} kW`,
        number: (car) => car.motorPowerKw ?? null,
        better: 'higher',
        unit: 'kW',
      },
      {
        label: 'Power',
        value: (car) => (car.power ? `${car.power} ${car.powerUnit}` : null),
        number: (car) => car.power,
        better: 'higher',
        unit: 'hp',
      },
      {
        label: 'Torque',
        value: (car) => (car.torque ? `${car.torque} Nm` : null),
        number: (car) => car.torque,
        better: 'higher',
        unit: 'Nm',
      },
      {
        label: '0–100 km/h',
        value: (car) => zeroToHundred(car),
        number: (car) => (zeroToHundred(car) ? car.acceleration : null),
        better: 'lower',
        unit: 'seconds',
        note: (car) => (reachesHundred(car) ? null : `Doesn’t reach 100 km/h (tops out at ${car.topSpeed} km/h)`),
      },
      {
        label: 'Top speed',
        value: (car) => (car.topSpeed ? `${car.topSpeed} km/h` : null),
        number: (car) => car.topSpeed,
        better: 'higher',
        unit: 'km/h',
      },
      { label: 'Drive type', value: (car) => car.driveType?.trim() || null },
      { label: 'Engine', value: (car) => (car.engineCapacity ? `${car.engineCapacity} cc` : null) },
    ],
  },
  {
    title: 'Dimensions & practicality',
    rows: [
      { label: 'Length', value: (car) => (car.lengthMm ? `${car.lengthMm} mm` : null) },
      { label: 'Width', value: (car) => (car.widthMm ? `${car.widthMm} mm` : null) },
      { label: 'Height', value: (car) => (car.heightMm ? `${car.heightMm} mm` : null) },
      { label: 'Wheelbase', value: (car) => (car.wheelbaseMm ? `${car.wheelbaseMm} mm` : null) },
      {
        label: 'Ground clearance',
        value: (car) => formatSpan(car.groundClearanceMm, car.groundClearanceMaxMm, 'mm'),
      },
      {
        label: 'Boot space',
        value: (car) =>
          car.bootCapacityL === null || car.bootCapacityL === undefined
            ? null
            : `${car.bootCapacityL} L`,
        number: (car) => car.bootCapacityL ?? null,
        better: 'higher',
        unit: 'litres',
      },
      {
        label: 'Kerb weight',
        value: (car) =>
          car.kerbWeightKg === null || car.kerbWeightKg === undefined
            ? null
            : `${car.kerbWeightKg} kg`,
      },
      { label: 'Seats', value: (car) => (car.seats ? String(car.seats) : null) },
    ],
  },
  {
    title: 'Pakistan market',
    rows: [
      { label: 'Availability', value: (car) => car.availability?.trim() || null },
      { label: 'Official distributor', value: (car) => car.distributor?.trim() || null },
      { label: 'Warranty', value: (car) => car.warranty?.trim() || null },
    ],
  },
]

export function CarComparison({ cars, available, max }: CarComparisonProps) {
  const router = useRouter()
  const [adding, setAdding] = React.useState(false)
  const [onlyDifferences, setOnlyDifferences] = React.useState(false)
  const [copied, setCopied] = React.useState(false)
  const addRef = React.useRef<HTMLDivElement>(null)

  // The picker takes focus as it replaces the "Add a car" button.
  React.useEffect(() => {
    if (adding) addRef.current?.querySelector<HTMLButtonElement>('button[role="combobox"]')?.focus()
  }, [adding])

  const go = (ids: string[]) => {
    setAdding(false)
    // Remembered before navigating: emptying the table goes to /cars, which
    // has no ids for the page's own sync to write.
    writeComparedIds(ids)
    // Keeps `from`, so "Back to <car>" survives adding or removing a car.
    const from = new URLSearchParams(window.location.search).get('from')
    router.push(
      ids.length === 0
        ? '/cars'
        : `/cars/compare?ids=${ids.join(',')}${from ? `&from=${encodeURIComponent(from)}` : ''}`,
    )
  }

  /**
   * Which rows to show.
   *
   * A row with no figures at all is always dropped. With the toggle on, so is
   * one where every car reads the same — including rows where they are all
   * blank, since "neither has it" is not a difference.
   */
  const groups = React.useMemo(
    () =>
      GROUPS.map((group) => ({
        title: group.title,
        rows: group.rows.filter((row) => {
          const values = cars.map((car) => row.value(car))
          if (values.every((value) => value === null)) return false
          if (!onlyDifferences) return true
          return new Set(values.map((value) => value ?? '—')).size > 1
        }),
      })).filter((group) => group.rows.length > 0),
    [cars, onlyDifferences],
  )

  const allRows = React.useMemo(() => groups.flatMap((group) => group.rows), [groups])

  /**
   * Row winners, and the maximum in each row for the bars.
   *
   * A winner needs a direction, at least two cars with the figure, and no tie —
   * a "Best" badge on a value another car matches exactly would mislead, and one
   * on a row only a single car has a figure for says nothing at all.
   */
  const analysis = React.useMemo(() => {
    const winners = new Map<string, string>()
    const scales = new Map<string, number>()

    for (const row of allRows) {
      if (!row.number) continue

      const scored = cars
        .map((car) => ({ id: car.id, value: row.number!(car) }))
        .filter((entry): entry is { id: string; value: number } => entry.value !== null)

      if (scored.length === 0) continue
      scales.set(row.label, Math.max(...scored.map((entry) => entry.value)))

      if (!row.better || scored.length < 2) continue

      const best =
        row.better === 'higher'
          ? Math.max(...scored.map((entry) => entry.value))
          : Math.min(...scored.map((entry) => entry.value))

      const holders = scored.filter((entry) => entry.value === best)
      if (holders.length === 1 && holders[0]) winners.set(row.label, holders[0].id)
    }

    return { winners, scales, measured: winners.size }
  }, [cars, allRows])

  const cheapest = Math.min(...cars.map((car) => car.price.min))

  const wins = (id: string) =>
    Array.from(analysis.winners.values()).filter((winner) => winner === id).length

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      // Clipboard access is denied outside a secure context and in some
      // browsers' settings. The URL is in the address bar either way, so
      // there is nothing worth interrupting the reader about.
    }
  }

  const canAdd = cars.length < max && available.length > 0

  // The cars come in as the catalogue's cards do, and a car added later too.
  const cardsRef = React.useRef<HTMLDivElement>(null)
  useCarEntrance(cardsRef)

  return (
    <div>
      {/* ── The answer, before the table ─────────────────────────── */}
      {/*
        Compact, two to a row even on a phone. These were full-width cards with
        a 16:10 photograph each, so a four-car comparison was four screens of
        pictures before the first row of the table — the part of the page that
        answers the question. A short photo strip keeps each car recognisable
        and gets the table on screen far sooner.
      */}
      <div
        ref={cardsRef}
        className={cn(
          'grid grid-cols-2 gap-3 sm:gap-4',
          cars.length === 3 && 'lg:grid-cols-3',
          cars.length >= 4 && 'lg:grid-cols-4',
        )}
      >
        {cars.map((car) => {
          const won = wins(car.id)
          const premium = car.price.min - cheapest

          return (
            /* The grid item takes the entrance (GSAP writes its transform);
               the card inside takes the hover lift (the translate property),
               so neither overwrites the other. */
            <div key={car.id} className={CAR_ENTRANCE_ITEM}>
              <div className={cn(CARD, CAR_HOVER, 'group flex h-full flex-col overflow-hidden rounded-[22px] sm:rounded-[28px]')}>
                <button
                  type="button"
                  onClick={() => go(cars.filter((entry) => entry.id !== car.id).map((entry) => entry.id))}
                  aria-label={`Remove ${carDisplayName(car)} from comparison`}
                  className="absolute right-2.5 top-2.5 z-10 grid h-11 w-11 place-items-center rounded-full border border-ink/10 bg-white text-ink shadow-e1 transition-colors hover:bg-ink hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
                >
                  <X size={16} aria-hidden="true" />
                </button>
  
                <Link
                  href={`/cars/${car.slug}`}
                  className="flex flex-1 flex-col focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ink"
                >
                  <span className={cn(STAGE, STAGE_HOVER, 'mx-1.5 mt-1.5 block aspect-[16/10] rounded-[18px] lg:aspect-[2/1] sm:mx-2 sm:mt-2 sm:rounded-[22px]')}>
                    {car.image ? (
                      <CarPhoto
                        src={car.image}
                        alt={carDisplayName(car)}
                        sizes="(max-width: 640px) 50vw, 320px"
                        className="inset-x-[6%] bottom-[2%] top-[6%]"
                        imageClassName={PHOTO_HOVER}
                      />
                    ) : (
                      <span className="absolute inset-x-[6%] bottom-[2%] top-[6%] block">
                        <PhotoFrame src={undefined} alt={carDisplayName(car)} sizes="(max-width: 640px) 50vw, 320px" className="bg-transparent" />
                      </span>
                    )}
                  </span>
  
                  <span className="block p-3 sm:px-5 sm:pb-5 sm:pt-4">
                    {/* Same treatment as the catalogue card, so a car looks like
                        itself in both places. */}
                    <span className="flex items-start justify-between gap-2">
                      <span className="min-w-0 leading-snug">
                        <span className="block font-mono text-[10.5px] font-semibold uppercase tracking-[0.14em] text-muted">{car.brand}</span>
                        <span className="mt-1 block font-display text-[19px] leading-[1.08] text-ink sm:text-[24px]">
                          {car.model}
                        </span>
                        {/* The trim beneath, not appended: a comparison column is
                            narrow, and this is the one screen where two rows of the
                            same model may sit side by side — so the trim is the only
                            thing telling them apart and it must not be truncated
                            into the model name. */}
                        {distinctVariant(car) ? (
                          <span className="mt-1 block text-[12.5px] leading-snug text-muted">
                            {distinctVariant(car)}
                          </span>
                        ) : null}
                      </span>
                      <Tag tone={CATEGORY_TONE[car.category]} mono className="hidden shrink-0 sm:inline-flex">
                        {car.category}
                      </Tag>
                    </span>
  
                    <span className="mt-3 block border-t border-ink/10 pt-3 font-mono text-[14px] font-semibold leading-snug tracking-[-0.01em] text-ink sm:text-[17px]">
                      {car.price.display}
                    </span>
  
                    {/* The gap from the cheapest car in the comparison, which is
                        the number a buyer is actually weighing. Absent on the
                        cheapest one rather than printed as zero. */}
                    <span className="mt-1 block text-xs text-muted">
                      {premium === 0 ? (
                        <span className="font-semibold text-[#157A45]">Lowest price here</span>
                      ) : (
                        <>+{formatPkr(premium).replace('PKR ', '')} vs cheapest</>
                      )}
                    </span>
                  </span>
                </Link>
  
                {/* Wins are stated with their denominator. "4" alone is a boast;
                    "4 of 7 measured" is a fact the reader can check. */}
                {analysis.measured > 0 ? (
                  <p className="mt-auto flex items-center gap-2 border-t border-ink/10 bg-chalk/60 px-3 py-2.5 text-xs sm:px-5">
                    <Trophy
                      size={12}
                      aria-hidden="true"
                      className={won > 0 ? 'text-volt-ink' : 'text-fog'}
                    />
                    <span className={won > 0 ? 'font-semibold text-ink' : 'text-muted'}>
                      Leads {won} of {analysis.measured} measured {analysis.measured === 1 ? 'row' : 'rows'}
                    </span>
                  </p>
                ) : null}
              </div>
            </div>
          )
        })}

      </div>

      {/* ── Table controls ──────────────────────────────────────── */}
      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <label className="inline-flex min-h-11 cursor-pointer items-center gap-2.5 text-sm font-medium text-ink">
          <input
            type="checkbox"
            checked={onlyDifferences}
            onChange={(event) => setOnlyDifferences(event.target.checked)}
            className="h-[18px] w-[18px] rounded accent-ink"
          />
          Only show differences
        </label>

        {/*
          Adding a car sits here rather than as a fifth tile in the grid above.
          The dashed placeholder took a full column's width to hold one action
          and made a two-car comparison look like it was missing something — a
          control among the other controls reads as optional, which it is.

          The select replaces the button in place instead of opening a panel:
          one step, and the row keeps its height so nothing below it shifts.
        */}
        {canAdd ? (
          adding ? (
            <div ref={addRef} className="flex min-w-0 items-center gap-2">
              <ThemedSelect
                value=""
                placeholder="Choose a car…"
                aria-label="Add a car to the comparison"
                onChange={(value) => value && go([...cars.map((car) => car.id), value])}
                className="px-4"
                wrapperClassName="min-w-0 max-w-[16rem]"
                options={available.map((car) => ({
                  value: car.id,
                  label: `${carDisplayName(car)} — ${car.price.display}`,
                }))}
              />
              <button
                type="button"
                onClick={() => setAdding(false)}
                aria-label="Cancel adding a car"
                className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-muted transition-colors hover:bg-ink/5 hover:text-ink"
              >
                <X size={16} aria-hidden="true" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setAdding(true)}
              className={btnClass('ink', 'sm', 'h-11')}
            >
              <Plus size={14} aria-hidden="true" />
              Add a car
              <span className="font-mono text-xs opacity-60">
                {cars.length}/{max}
              </span>
            </button>
          )
        ) : null}

        <button
          type="button"
          onClick={copyLink}
          className={btnClass('ghost', 'sm', 'h-11')}
        >
          {copied ? (
            <Check size={14} aria-hidden="true" className="text-[#157A45]" />
          ) : (
            <Link2 size={14} aria-hidden="true" />
          )}
          {copied ? 'Link copied' : 'Copy link'}
        </button>
      </div>

      {/* ── The table ───────────────────────────────────────────── */}
      {/* One pane, one blur. The scroll container carries the glass so the
          table inside it composites once rather than per cell. */}
      {/*
        The pane scrolls both ways, so the car names can stick.

        A sticky header cannot stick to the viewport from inside an
        overflow-x container — that container becomes its scroll parent on both
        axes. So the pane is given a height of its own (the viewport below the
        navbar) and scrolls vertically too; inside it the header row sticks at
        the top and the label column at the left, and a reader thirty rows down
        still knows which column is which car.

        No overscroll-contain. The pane is nearly a screen tall, so with the
        pointer on it a reader scrolled the table to its end and then nothing:
        the page below (the "add a car" panel, the footer) could not be reached
        without moving off the table. Left to chain, the wheel or swipe moves
        the table to its end and then carries on down the page.
      */}
      <div data-reveal="" data-compare-pane="" className="mt-4 max-h-[calc(100dvh-var(--nav-h)-2rem)] overflow-auto rounded-[22px] border border-ink/10 bg-white shadow-e1">
        <table className="w-full min-w-[42rem] border-collapse text-left">
          <caption className="sr-only">
            Specification comparison of {cars.map((car) => carDisplayName(car)).join(', ')}
          </caption>

          <colgroup>
            <col className="w-40" />
            {cars.map((car) => (
              <col key={car.id} />
            ))}
          </colgroup>

          <thead>
            <tr>
              <th
                scope="col"
                className="sticky left-0 top-0 z-30 border-b border-ink/10 bg-white px-4 py-3 text-left font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-muted"
              >
                Car
              </th>
              {cars.map((car) => (
                <th
                  key={car.id}
                  scope="col"
                  className="sticky top-0 z-20 border-b border-l border-ink/10 bg-white px-4 py-3 text-left align-bottom"
                >
                  <span className="block text-sm font-semibold leading-snug text-ink">
                    {brandBeforeModel(car)}{brandBeforeModel(car) ? " " : null}<span className={brandBeforeModel(car) ? "font-normal text-muted" : undefined}>{car.model}</span>
                  </span>
                  {distinctVariant(car) ? (
                    <span className="mt-0.5 block text-xs leading-snug text-muted">
                      {distinctVariant(car)}
                    </span>
                  ) : null}
                </th>
              ))}
            </tr>
          </thead>

          <tbody>
            {groups.map((group) => (
              <React.Fragment key={group.title}>
                {/* A heading row rather than a separate table per group: one
                    table keeps the columns aligned across every section, which
                    is the only reason to use a table here at all. */}
                <tr>
                  {/*
                    A real heading, not a caption. These were 11px grey
                    uppercase with no ground, which on a table of bold figures read as
                    incidental — the reader lost track of which block they were
                    in halfway down. As a mono band on chalk they divide
                    the table the way a section title should.
                  */}
                  <th
                    scope="colgroup"
                    colSpan={cars.length + 1}
                    className="border-y border-ink/10 bg-chalk px-4 py-3 text-left font-mono text-xs font-semibold uppercase tracking-[0.16em] text-volt-ink"
                  >
                    {group.title}
                  </th>
                </tr>

                {group.rows.map((row) => {
                  const scale = analysis.scales.get(row.label)

                  return (
                    <tr key={row.label} className="border-b border-ink/[0.07] last:border-b-0">
                      {/* Opaque, unlike the
                          cells around it: a translucent pinned cell lets the
                          columns scrolling beneath it show through, which is
                          unreadable exactly when the label matters. */}
                      <th
                        scope="row"
                        className="sticky left-0 z-10 bg-white px-4 py-3.5 text-left align-middle text-sm font-normal text-muted"
                      >
                        {row.label}
                      </th>

                      {cars.map((car) => {
                        const value = row.value(car)
                        const isBest = analysis.winners.get(row.label) === car.id
                        const number = row.number?.(car) ?? null

                        /**
                         * The bar's width.
                         *
                         * Relative to the largest value in this row, not to some
                         * absolute maximum — the comparison is between these
                         * cars, and a 240 kW charger drawn against a
                         * hypothetical 350 kW one would understate it. A floor
                         * of 6% keeps the smallest value visible as a bar
                         * rather than a hairline.
                         */
                        const width =
                          number !== null && scale ? Math.max(6, (number / scale) * 100) : 0

                        return (
                          <td
                            key={car.id}
                            className="border-l border-ink/[0.07] px-4 py-3.5 align-middle"
                          >
                            {value ? (
                              <div>
                                <div className="flex items-center gap-2">
                                  <span className={cn('text-sm font-semibold text-ink', /^\d/.test(value) && 'font-mono text-[13.5px]')}>
                                    {value}
                                  </span>
                                  {isBest ? (
                                    <span className="shrink-0 rounded-full border border-volt-edge bg-volt-tint px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.1em] text-volt-ink">
                                      Best
                                    </span>
                                  ) : null}
                                </div>

                                {width > 0 ? (
                                  <div
                                    aria-hidden="true"
                                    className="mt-2 h-1 w-full overflow-hidden rounded-full bg-ink/[0.08]"
                                  >
                                    <div
                                      style={{ width: `${width}%` }}
                                      className={cn(
                                        'h-full rounded-full transition-all duration-500',
                                        isBest ? 'bg-ink' : 'bg-ink/25',
                                      )}
                                    />
                                  </div>
                                ) : null}
                              </div>
                            ) : row.note?.(car) ? (
                              <span className="text-sm text-muted">{row.note(car)}</span>
                            ) : (
                              <span className="text-sm text-fog">
                                <span aria-hidden="true">—</span>
                                <span className="sr-only">Not published</span>
                              </span>
                            )}
                          </td>
                        )
                      })}
                    </tr>
                  )
                })}
              </React.Fragment>
            ))}
          </tbody>
        </table>
      </div>

      <div data-reveal="" className="mt-5 flex flex-col gap-2 text-xs leading-relaxed text-muted">
        <p>
          A dash means the figure was not published for that car, not that it is zero.
          Bars are scaled to the largest value in their own row, so they compare these
          cars against each other and nothing else.
        </p>
        <p>
          <span className="font-semibold text-ink">Best</span> marks the strongest
          published figure in a row where more than one car has one and nothing ties. It
          is never shown on price, powertrain, connector or engine size — there, higher or
          lower is a matter of what you want rather than better.
        </p>
      </div>
    </div>
  )
}
