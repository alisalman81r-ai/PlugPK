// src/components/cars/RunningCost.tsx
'use client'

import * as React from 'react'

import { ToolField } from '@/components/tools/ToolField'
import { CARD, Eyebrow } from '@/components/v2/ui'
import {
  PETROL_PRICE,
  PETROL_PRICE_DATE,
  RUNNING_COST_DEFAULTS,
  RUNNING_COST_SOURCES,
} from '@/data/running-cost'
import { cn } from '@/lib/utils'

/**
 * "What it costs to run": this car's monthly energy bill against a petrol car
 * covering the same distance.
 *
 * Every input is the reader's to change. The car's energy use is its published
 * estimate; where that is a span (15.4–16.6 kWh/100 km) the cost is a span
 * too, rather than a midpoint nobody quoted. A self-charging hybrid is costed
 * from its published petrol use instead.
 */

export interface RunningCostProps {
  title: string
  /** kWh per 100 km, low and (optional) high end. For a car with a plug. */
  consumption?: number | null
  consumptionMax?: number | null
  /**
   * Petrol in litres per 100 km, for a self-charging hybrid (no plug, so no
   * kWh figure). Used only when `consumption` is absent.
   */
  fuelConsumption?: number | null
  fuelConsumptionMax?: number | null
  /** A plug-in or range-extender: the figures assume every km on battery. */
  pluginHybrid?: boolean
}

const rupees = (amount: number) => `Rs ${Math.round(amount).toLocaleString('en-US')}`
/** "Rs 11,550–12,450", or a single figure where both ends print the same. */
const span = (low: number, high: number, format: (n: number) => string) =>
  format(low) === format(high) ? format(low) : `${format(low)}–${format(high).replace(/^Rs /, '')}`

/** A positive number from a field, or null while it is empty or not one. */
function parse(text: string): number | null {
  const value = Number(text)
  return text.trim() !== '' && Number.isFinite(value) && value > 0 ? value : null
}

export function RunningCost({
  title,
  consumption,
  consumptionMax,
  fuelConsumption,
  fuelConsumptionMax,
  pluginHybrid = false,
}: RunningCostProps) {
  // Charged from the grid (kWh) or, for a hybrid, fuelled only with petrol (L).
  const electric = !!consumption && consumption > 0
  const base = (electric ? consumption : fuelConsumption) ?? 0
  const baseMax = electric ? consumptionMax : fuelConsumptionMax

  const [km, setKm] = React.useState(String(RUNNING_COST_DEFAULTS.kmPerMonth))
  const [rate, setRate] = React.useState(String(RUNNING_COST_DEFAULTS.electricityRate))
  const [petrol, setPetrol] = React.useState(String(PETROL_PRICE))
  const [mileage, setMileage] = React.useState(String(RUNNING_COST_DEFAULTS.petrolKmPerLitre))

  const distance = parse(km)
  const perUnit = parse(rate)
  const perLitre = parse(petrol)
  const kmPerLitre = parse(mileage)
  const high = baseMax && baseMax > base ? baseMax : base
  // A hybrid's own fuel is bought at the petrol price; a plug-in's at the unit rate.
  const unitPrice = electric ? perUnit : perLitre

  const result =
    distance && unitPrice && perLitre && kmPerLitre && base > 0
      ? (() => {
          const evLow = (distance * base * unitPrice) / 100
          const evHigh = (distance * high * unitPrice) / 100
          const petrolCost = (distance / kmPerLitre) * perLitre
          return {
            evLow,
            evHigh,
            petrolCost,
            saveLow: petrolCost - evHigh,
            saveHigh: petrolCost - evLow,
            evPerKmLow: evLow / distance,
            evPerKmHigh: evHigh / distance,
            petrolPerKm: petrolCost / distance,
          }
        })()
      : null

  const perKm = (n: number) => `Rs ${n.toFixed(1)}`

  return (
    <section>
      <Eyebrow>Running cost</Eyebrow>
      <h2 data-split="" className="font-display text-[clamp(30px,3.4vw,48px)] leading-[1.04] text-ink text-balance">
        {title}
      </h2>
      <p className="mt-3 max-w-[46rem] text-[15px] leading-[1.6] text-muted">
        {electric
          ? 'Charging at home against a petrol car doing the same distance. Change any figure to match your own driving and your electricity bill.'
          : 'This hybrid’s petrol against an ordinary petrol car doing the same distance. Change any figure to match your own driving.'}
      </p>

      <div data-reveal="" className={cn(CARD, 'mt-7 p-5 sm:p-7')}>
        <div className={cn('grid items-start gap-4 sm:grid-cols-2', electric ? 'lg:grid-cols-4' : 'lg:grid-cols-3')}>
          <ToolField
            label="Distance / month"
            inputMode="decimal"
            type="number"
            min={1}
            value={km}
            onChange={(e) => setKm(e.target.value)}
            unit="km"
          />
          {electric ? (
            <ToolField
              label="Electricity"
              inputMode="decimal"
              type="number"
              min={0.1}
              step={0.1}
              value={rate}
              onChange={(e) => setRate(e.target.value)}
              unit="Rs/kWh"
              hint="Your bill’s per-unit rate"
            />
          ) : null}
          <ToolField
            label="Petrol"
            inputMode="decimal"
            type="number"
            min={0.1}
            step={0.01}
            value={petrol}
            onChange={(e) => setPetrol(e.target.value)}
            unit="Rs/L"
            hint={`Price from ${PETROL_PRICE_DATE}`}
          />
          <ToolField
            label="Petrol car mileage"
            inputMode="decimal"
            type="number"
            min={0.1}
            step={0.1}
            value={mileage}
            onChange={(e) => setMileage(e.target.value)}
            unit="km/L"
            hint="The car you’d otherwise drive"
          />
        </div>

        {result ? (
          <div aria-live="polite" className="mt-6 grid grid-cols-1 gap-3 lg:grid-cols-3">
            {/* Three across from lg only: a rupee range such as "Rs 13,425–14,475"
                needs about 230px, and at tablet width a third of the card broke
                it over two lines. Below lg they stack, as on a phone. */}
            <Figure
              label="This car / month"
              value={span(result.evLow, result.evHigh, rupees)}
              sub={`${span(result.evPerKmLow, result.evPerKmHigh, perKm)} per km`}
            />
            <Figure
              label="Petrol car / month"
              value={rupees(result.petrolCost)}
              sub={`${perKm(result.petrolPerKm)} per km`}
            />
            <Figure
              highlight={result.saveLow > 0}
              label="You save / month"
              value={
                result.saveHigh <= 0
                  ? 'No saving'
                  : span(Math.max(0, result.saveLow), result.saveHigh, rupees)
              }
              sub={
                result.saveHigh > 0
                  ? `${span(Math.max(0, result.saveLow) * 12, result.saveHigh * 12, rupees)} a year`
                  : 'At these figures petrol costs no more'
              }
            />
          </div>
        ) : (
          <p className="mt-6 rounded-2xl bg-chalk px-5 py-4 text-[14.5px] text-muted">
            Enter a number above zero in every field to see the cost.
          </p>
        )}

        <p className="mt-5 text-xs leading-relaxed text-muted">
          {electric ? (
            <>
              Estimates. Uses this car&rsquo;s estimated {span(base, high, (n) => String(n))} kWh/100 km and home
              charging at the rate above; public chargers usually cost more per unit.
            </>
          ) : (
            <>
              Estimates. Uses this hybrid&rsquo;s published {span(base, high, (n) => String(n))} L/100 km (about{' '}
              {span(100 / high, 100 / base, (n) => n.toFixed(1))} km/L), a test-cycle figure; city traffic and AC
              change it.
            </>
          )}
          {pluginHybrid
            ? ' As a plug-in, it is costed as if every kilometre were driven on battery; beyond its electric range it burns petrol.'
            : null}{' '}
          {electric ? 'Distance, electricity rate and mileage' : 'Distance and the other car’s mileage'} are starting
          values, not sourced figures. Based on:{' '}
          {/* A hybrid buys no electricity, so the tariff source does not apply.
              Named, not linked: the page sends no one to another site. */}
          {RUNNING_COST_SOURCES.filter((source) => electric || !/NEPRA/.test(source.label))
            .map((source) => source.label)
            .join('; ')}
          .
        </p>
      </div>
    </section>
  )
}

function Figure({ label, value, sub, highlight = false }: { label: string; value: string; sub: string; highlight?: boolean }) {
  return (
    <div className={cn('rounded-2xl px-5 py-4', highlight ? 'bg-volt-tint ring-1 ring-volt-edge' : 'bg-chalk')}>
      <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">{label}</p>
      <p className="mt-2 font-mono text-[clamp(22px,2.2vw,28px)] font-semibold leading-none tabular-nums tracking-[-0.02em] text-ink">
        {value}
      </p>
      <p className="mt-2 text-[13px] text-muted">{sub}</p>
    </div>
  )
}
