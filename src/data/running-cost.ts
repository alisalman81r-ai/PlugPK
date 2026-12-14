// src/data/running-cost.ts
//
// Starting figures for "What it costs to run" on a car's page.
//
// ── The rule ────────────────────────────────────────────────────────────
//
// Two kinds of number live here and they are kept apart on purpose.
//
//   SOURCED  the petrol price. A published, dated figure with its source,
//            shown on the page with its date. Update PETROL_PRICE and
//            PETROL_PRICE_DATE together when OGRA notifies a new price.
//
//   ASSUMED  distance per month, the home electricity rate and the petrol
//            car's mileage. These belong to the reader, not to a source — a
//            driver in Karachi on a high slab and one in Lahore on a protected
//            slab pay very different rates for the same car. They are only a
//            starting point, every one is an editable field, and the page says
//            so next to them.
//
// The car's own energy use comes from its `consumption` field, already
// marked "(est.)" across the site. A car without one gets no section.
//
// No CO₂ figure is given. A fair saving needs Pakistan's grid emission factor,
// and no current official figure could be found (the widely quoted 0.566
// tCO₂/MWh baseline rests on 2009–11 fuel data). Add one here, with its
// source, before showing emissions.

export const PETROL_PRICE = 362
export const PETROL_PRICE_DATE = '5 Nov 2026'

// What the running cost rests on, by name; the page links to no other site.
// Where each was read, for whoever updates them:
//   petrol:      https://en.dailypakistan.com.pk/04-Nov-2026/petrol-price-falls-to-rs362-as-pakistan-announces-fresh-fuel-relief
//   electricity: https://pakobserver.net/pakistan-electricity-tariff-slabs-for-2026-remain-unchanged-category-wise-unit-rates/
export const RUNNING_COST_SOURCES = [
  { label: 'Petrol price from 5 Nov 2026 (OGRA, as reported)' },
  { label: 'NEPRA domestic slab rates' },
] as const

/** Assumed starting values — the reader's own figures replace them. */
export const RUNNING_COST_DEFAULTS = {
  kmPerMonth: 1500,
  /**
   * PKR per kWh at home. NEPRA's domestic base rates run from about Rs 10.54
   * (protected) to Rs 47.69 (over 700 units) before taxes and surcharges, and
   * charging an EV at home usually lifts a household into the upper slabs.
   */
  electricityRate: 50,
  /** km per litre for the petrol car being replaced. */
  petrolKmPerLitre: 12,
} as const
