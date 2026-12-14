// src/lib/cars.ts

import { cars, type Car, type CarCategory, type ConnectorStandard } from '@/data/cars'

/**
 * Everything that reads the car database.
 *
 * Pure helpers over a list of cars, plus readers that default to the seed.
 *
 * The rows now live in the database (see lib/db/car-queries.ts) and this module
 * no longer owns them. Every helper that judges a set — brands, categories,
 * connectors, insights, similar cars — takes the list to judge, so it describes
 * whatever the caller loaded rather than the seed. They default to the module so
 * scripts/verify-cars.ts and any other consumer keep working against a fixed,
 * reviewable set.
 *
 * Was: the only module that touches src/data/cars.ts, so moving the rows into the
 * database later is a change here and nowhere else. Pure functions over arrays
 * — no caching, no indexes: a few dozen cars filter in well under a frame, and
 * an index is one more thing to invalidate when a row is added.
 */

export type { Car, CarCategory, ConnectorStandard }

export const CATEGORY_ORDER: CarCategory[] = ['EV', 'PHEV', 'REEV', 'Hybrid']

export function getAllCars(): Car[] {
  return [...cars]
}

export function getCarBySlug(slug: string): Car | undefined {
  return cars.find((car) => car.slug === slug)
}

export function getCarsByIds(ids: string[]): Car[] {
  // Mapped over ids rather than filtered over cars, so the result follows the
  // order the user picked them in — which is the order the comparison shows.
  return ids
    .map((id) => cars.find((car) => car.id === id))
    .filter((car): car is Car => Boolean(car))
}

/** Brands present in the data, alphabetical. Never a hardcoded list. */
export function getBrands(list: Car[] = cars): string[] {
  return Array.from(new Set(list.map((car) => car.brand))).sort((a, b) => a.localeCompare(b))
}

/** Only the categories that actually have cars — no empty "Hybrid" chip. */
export function getCategories(list: Car[] = cars): CarCategory[] {
  const present = new Set(list.map((car) => car.category))
  return CATEGORY_ORDER.filter((category) => present.has(category))
}

export function getConnectors(list: Car[] = cars): ConnectorStandard[] {
  const present = new Set<ConnectorStandard>()
  for (const car of list) for (const connector of car.connector ?? []) present.add(connector)
  return Array.from(present).sort((a, b) => a.localeCompare(b))
}

/** The full price span in the data, for the range slider's bounds. */
export function getPriceBounds(): { min: number; max: number } {
  const values = cars.flatMap((car) => [car.price.min, car.price.max])
  return { min: Math.min(...values), max: Math.max(...values) }
}

// ─── Pakistani money ────────────────────────────────────────

/**
 * Rupees as Lakh and Crore.
 *
 * Not Intl.NumberFormat: 'en-PK' groups in the Western thousands pattern, so
 * 15,000,000 comes out "15,000,000" rather than the "1.5 Cr" a buyer here
 * reads. Crore is shown to two places (1.0649 Cr reads as "1.06 Cr"), the way
 * buyers here quote it; trailing zeros are trimmed so 1.50 Cr prints "1.5 Cr".
 */
export function formatPkr(rupees: number): string {
  const trim = (value: number, places: number) =>
    Number(value.toFixed(places)).toString().replace(/\.0+$/, '')

  /*
    The unit is chosen after rounding, not before.

    It used to compare the raw figure against a crore, so 9,999,999 went down
    the lakh branch and rounded there to "100 Lakh" — a number that is a crore
    in everything but name, printed in the unit nobody uses above 99. Rounding
    to the lakh's two places first and then asking whether that reached 100
    sends it to "1 Cr", which is what a buyer would say.
  */
  if (rupees >= 100_000) {
    const lakh = Number((rupees / 100_000).toFixed(2))
    if (lakh >= 100) return `PKR ${trim(rupees / 10_000_000, 2)} Cr`
    return `PKR ${trim(lakh, 2)} Lakh`
  }
  return `PKR ${rupees.toLocaleString('en-PK')}`
}

/**
 * A published span as one string: "410–450 km", or "271 km" when both ends
 * are the same figure.
 *
 * Several rows store the same number as both ends — a source that quoted one
 * figure into a two-column field — and every surface printed them as
 * "271–271 km", which reads as a typo and suggests a range that does not
 * exist. One helper for every surface, so the card, the spec sheet and the
 * comparison cannot disagree about it.
 */
export function formatSpan(
  low: number | null | undefined,
  high: number | null | undefined,
  unit: string,
): string | null {
  if (low === null || low === undefined) return null
  if (high === null || high === undefined || high === low) return `${low} ${unit}`
  return `${low}–${high} ${unit}`
}

/**
 * Whether a 0–100 km/h figure means anything for this car.
 *
 * The Alektra quadricycles top out at 45–50 km/h, so a "0–100 km/h" slot on
 * them is a slot that can never be filled — and a blank one reads as "not
 * published" rather than "not possible". Only a published top speed below 100
 * rules it out; an unknown top speed does not.
 */
export function reachesHundred(car: Pick<Car, 'topSpeed'>): boolean {
  return car.topSpeed === null || car.topSpeed === undefined || car.topSpeed >= 100
}

/** The 0–100 km/h figure as printed, or null where there is none or it cannot apply. */
export function zeroToHundred(car: Pick<Car, 'acceleration' | 'accelerationUnit' | 'topSpeed'>): string | null {
  if (!car.acceleration || !reachesHundred(car)) return null
  return `${car.acceleration} ${car.accelerationUnit}`
}

/**
 * What a card shows.
 *
 * Prefers the published wording over anything derived, so "PKR 1.33–1.70 Cr"
 * appears exactly as quoted rather than being reassembled from two integers.
 */
/**
 * A published price string with its crore figures at two places:
 * "PKR 1.0649 Cr" → "PKR 1.06 Cr", "PKR 1.0761–1.199 Cr" → "PKR 1.08–1.2 Cr".
 * Lakh figures and everything else in the string are left as written. The
 * stored string keeps the full published precision; this is for display.
 */
export function tidyPriceDisplay(display: string): string {
  if (!/\bCr\b/i.test(display)) return display
  return display.replace(/\d+\.\d{3,}/g, (n) => Number(Number(n).toFixed(2)).toString())
}

export function formatCarPrice(car: Car): string {
  return car.price.display
}

// ─── Names, and where the variant goes ──────────────────────

/**
 * How a declared trim joins a car's name — decided here, once.
 *
 * `Car.variant` became public in Phase 4.1's plumbing, and five surfaces have to
 * render it: the catalogue card, the detail page's h1 and breadcrumb, the
 * comparison, and the SEO and structured-data strings. Five copies of
 * `variant ? '<model> <variant>' : model` repeated is five places for the two to
 * drift apart, and the drift is invisible until somebody notices the card and the
 * h1 disagree about what a car is called.
 *
 * Both helpers are pure string joins over data that is already there. Neither
 * invents, infers, or parses a variant out of a model name — a row with
 * `variant: null` gets its existing name back byte for byte, which is what keeps
 * all 35 undeclared rows rendering exactly as they did before.
 *
 * `fullName` and `model` are left alone deliberately. They are stored columns,
 * authored and crawled against, and the matcher compares `model` as published;
 * folding a trim into either would change what the pipeline thinks a car is
 * called. The variant is a display concern on top of them.
 */

/**
 * Brand, model and trim — the car's whole public identity.
 *
 * For alt text, aria-labels, `<option>` labels, table captions, SEO titles and
 * schema.org `name`: anywhere a car has to be identifiable on its own, with no
 * surrounding context to supply the brand.
 *
 * Built from `fullName` rather than `brand + model`, so it keeps whatever the
 * authored full name says — "Jaecoo J7 PHEV" is not "Jaecoo" + "J7 PHEV" in
 * every row, and reassembling it here would quietly rename cars.
 */
export function carDisplayName(car: Car): string {
  const variant = variantAfter(car.fullName, car.variant)
  return variant ? `${car.fullName} ${variant}` : car.fullName
}

/** The variant, unless `name` already ends with it. */
function variantAfter(name: string, variant: string | null | undefined): string | null {
  const v = variant?.trim()
  if (!v) return null
  const n = name.trim().toLowerCase()
  return n === v.toLowerCase() || n.endsWith(` ${v.toLowerCase()}`) ? null : v
}

/**
 * The brand to print before the model, or "" when the model already starts
 * with it: MG's "MG4" and "MG5 EV" printed as "MG MG4" beside the brand.
 */
export function brandBeforeModel(car: Pick<Car, 'brand' | 'model'>): string {
  const brand = car.brand.replace(/\s*\(.*\)$/, '').trim()
  return car.model.trim().toLowerCase().startsWith(brand.toLowerCase()) ? '' : car.brand
}

/**
 * The variant to show beside the MODEL, unless the model already ends with it.
 *
 * Some rows carry the trim in the name as well: model "HS Hybrid+" with
 * variant "Hybrid+", full name "MG4 EV Urban" with variant "Urban". Appending
 * the variant printed "MG HS Hybrid+ Hybrid+" and "MG4 EV Urban Urban". The
 * surfaces that show the model and then its trim (the hero, the comparison
 * column, a card's eyebrow) read it through here; carDisplayName does the same
 * against the full name. The spec sheet's "Variant" row shows the field as stored.
 */
export function distinctVariant(car: Pick<Car, 'variant' | 'model'>): string | null {
  return variantAfter(car.model, car.variant)
}

/**
 * Model and trim, without the brand.
 *
 * For the surfaces that already show the brand separately — the card's eyebrow,
 * the detail page's brand line, the comparison's column head, the breadcrumb's
 * brand crumb. Prepending the brand again in those places would print it twice.
 */
export function carModelName(car: Car): string {
  const variant = distinctVariant(car)
  return variant ? `${car.model} ${variant}` : car.model
}

// ─── Search ─────────────────────────────────────────────────

/**
 * Brand, model, full name and category.
 *
 * Every whitespace-separated term must match, so "byd seal" narrows to the Seal
 * instead of returning every BYD plus every car with "seal" in it. Searching
 * "BYD" returns all four BYDs; "PHEV" returns the plug-in hybrids, since the
 * category is part of the haystack.
 */
export function searchCars(list: Car[], query: string): Car[] {
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean)
  if (terms.length === 0) return [...list]

  return list.filter((car) => {
    /*
      The variant joins the haystack, so a declared trim is searchable: with the
      Seal declaring "61.4 kWh RWD Comfort", "seal comfort" finds it. Undeclared
      rows contribute an empty string and match exactly as they did before.

      Still a substring test over normalised text, and still every term must
      match — no fuzzy matching, no scoring, nothing that could make a search
      term look like evidence of identity. This is a text filter over a list a
      person is already looking at; it has nothing to do with the matcher.
    */
    const haystack = [car.brand, car.model, car.variant ?? '', car.fullName, car.category]
      .join(' ')
      .toLowerCase()
    return terms.every((term) => haystack.includes(term))
  })
}

// ─── Filters ────────────────────────────────────────────────

export interface CarFilterState {
  brands: string[]
  categories: CarCategory[]
  connectors: ConnectorStandard[]
  /** Rupees. A car matches when its span overlaps this one. */
  priceMax: number | null
  /** Minimums — "at least this much". */
  minBattery: number | null
  minRange: number | null
  minPower: number | null
}

export const EMPTY_FILTERS: CarFilterState = {
  brands: [],
  categories: [],
  connectors: [],
  priceMax: null,
  minBattery: null,
  minRange: null,
  minPower: null,
}

export function hasActiveFilters(filters: CarFilterState): boolean {
  return (
    filters.brands.length > 0 ||
    filters.categories.length > 0 ||
    filters.connectors.length > 0 ||
    filters.priceMax !== null ||
    filters.minBattery !== null ||
    filters.minRange !== null ||
    filters.minPower !== null
  )
}

/**
 * The distance a car can go on electricity alone.
 *
 * An EV keeps it in `range` and a PHEV or REEV in `electricRange`, so a single
 * "range" filter has to read both or it would silently exclude every plug-in
 * hybrid the moment somebody dragged the slider.
 *
 * Chosen by category, not by whichever field is filled. It was
 * `range ?? electricRange`, and several plug-in rows also carry `range` — the
 * combined petrol-plus-battery figure, often over 1,000 km — so a PHEV ranked
 * above every EV on "Range: highest" and passed a 500 km minimum on a 100 km
 * battery. A full hybrid has no electric-only range, so it returns null.
 */
export function electricDistance(car: Car): number | null {
  return car.category === 'EV' ? car.range : car.electricRange
}

/** The upper end of the same electric-only span, or its single figure. */
export function electricDistanceMax(car: Car): number | null {
  return car.category === 'EV'
    ? (car.rangeMax ?? car.range)
    : (car.electricRangeMax ?? car.electricRange)
}

/**
 * All filters, ANDed.
 *
 * Empty groups mean "no constraint" rather than "match nothing", which is what
 * makes the sidebar start unfiltered. A minimum against a null spec excludes
 * the car — asking for 60 kWh cannot be satisfied by a battery nobody
 * published, and quietly including it would put an unknown in a list the user
 * asked to be certain about.
 */
export function filterCars(list: Car[], filters: CarFilterState): Car[] {
  return list.filter((car) => {
    if (filters.brands.length > 0 && !filters.brands.includes(car.brand)) return false
    if (filters.categories.length > 0 && !filters.categories.includes(car.category)) return false

    if (filters.connectors.length > 0) {
      const own = car.connector ?? []
      if (!filters.connectors.some((connector) => own.includes(connector))) return false
    }

    // Overlap, not "starts below": a 1.33–1.70 Cr car belongs in a search
    // capped at 1.5 Cr, because you can buy one for less than the cap.
    if (filters.priceMax !== null && car.price.min > filters.priceMax) return false

    if (filters.minBattery !== null) {
      if (car.batteryCapacity === null || car.batteryCapacity < filters.minBattery) return false
    }

    if (filters.minRange !== null) {
      const distance = electricDistance(car)
      if (distance === null || distance < filters.minRange) return false
    }

    if (filters.minPower !== null) {
      if (car.power === null || car.power < filters.minPower) return false
    }

    return true
  })
}

// ─── Sorting ────────────────────────────────────────────────

export type CarSort =
  'price-asc' | 'price-desc' | 'range-desc' | 'battery-desc' | 'power-desc' | 'newest'

export const SORT_LABELS: Record<CarSort, string> = {
  'price-asc': 'Price: low to high',
  'price-desc': 'Price: high to low',
  'range-desc': 'Range: highest',
  'battery-desc': 'Battery: largest',
  'power-desc': 'Power: highest',
  newest: 'Newest',
}

/**
 * Nulls sort last in every direction.
 *
 * A car with no published power is not the least powerful car — it is unknown,
 * and putting it at the top of "power: highest" would read as a claim. Sorting
 * it to the bottom regardless of direction keeps the ranked end of the list
 * meaningful.
 */
function compareDesc(a: number | null, b: number | null): number {
  if (a === null && b === null) return 0
  if (a === null) return 1
  if (b === null) return -1
  return b - a
}

export function sortCars(list: Car[], sort: CarSort): Car[] {
  const out = [...list]

  switch (sort) {
    case 'price-asc':
      return out.sort((a, b) => a.price.min - b.price.min)
    case 'price-desc':
      return out.sort((a, b) => b.price.max - a.price.max)
    case 'range-desc':
      return out.sort((a, b) => compareDesc(electricDistance(a), electricDistance(b)))
    case 'battery-desc':
      return out.sort((a, b) => compareDesc(a.batteryCapacity, b.batteryCapacity))
    case 'power-desc':
      return out.sort((a, b) => compareDesc(a.power, b.power))
    case 'newest':
      /**
       * The data carries no launch or listing date, so "newest" cannot be
       * answered from it. Rather than invent an order and present it as
       * recency, this keeps the authored order of the module — which is how the
       * list was supplied. Give a car a `listedAt` and this becomes a real
       * sort; until then it is honest about being the default order.
       */
      return out
    default:
      return out
  }
}

// ─── Which specs a category should show ─────────────────────

/**
 * The headline figures per powertrain.
 *
 * An EV's story is battery → range → how fast it charges. A PHEV's is battery →
 * electric range → the engine that takes over. Showing a PHEV an empty "range"
 * row, or an EV an empty "engine" row, is how a spec sheet starts looking
 * unfinished — so each category names its own fields and the card renders only
 * those.
 */
export function headlineSpecs(car: Car): Array<{ label: string; value: string }> {
  const out: Array<{ label: string; value: string }> = []

  const push = (label: string, value: string | null) => {
    if (value) out.push({ label, value })
  }

  const span = formatSpan

  push('Battery', car.batteryCapacity ? `${car.batteryCapacity} ${car.batteryUnit}` : null)

  if (car.category === 'EV') {
    push('Range', span(car.range, car.rangeMax, car.rangeUnit))
    push('DC charging', car.dcCharging ? `${car.dcCharging} ${car.dcChargingUnit}` : null)
    push('AC charging', car.acCharging ? `${car.acCharging} ${car.acChargingUnit}` : null)
  } else {
    push('Electric range', span(car.electricRange, car.electricRangeMax, car.rangeUnit))
    push('Engine', car.engineCapacity ? `${car.engineCapacity} cc` : null)
    push('Power', car.power ? `${car.power} ${car.powerUnit}` : null)
  }

  return out
}

/**
 * Exactly three rows for a card, in a fixed order, figure and unit kept apart.
 *
 * ── Why fixed slots, and not "whatever was published" ─────────────────
 *
 * headlineSpecs() answers "which figures does this car have", which is the
 * right question for a detail page and the wrong one for a grid. It returns two
 * rows for a car with two figures and four for a car with four, and — because
 * it skips the gaps — it returns them in whatever order the gaps left.
 *
 * That produced a real fault. The Toyota Corolla Cross Hybrid publishes no
 * battery capacity and, being a full hybrid, no electric-only range, so
 * headlineSpecs returned [Engine, Power] and the card read ENGINE / POWER /
 * BATTERY while the Chery Tiggo Cross HEV beside it read BATTERY / ENGINE /
 * POWER. Two cards of the same category, same three labels, different rows —
 * which defeats the only reason to put figures in a grid at all. Somebody
 * comparing five hybrids should be able to read straight down the second row.
 *
 * So the slots are declared per category and the data fills them. Row two of a
 * hybrid card is the engine on every hybrid card, whether or not that car
 * published one. Where it did not, the row says so with an em dash: a stated
 * absence, which is rule 1 of src/data/cars.ts — never a zero, never a
 * plausible number.
 *
 * ── Why each category has the slots it has ────────────────────────────
 *
 * An EV's is how much battery, how far it goes, how hard it pulls. A plug-in's
 * is how much battery, how far on electricity alone, and what takes over when
 * that runs out.
 *
 * The EV's third slot was DC charging speed first, which is the more
 * interesting figure and the wrong one to put here. Counted against the data:
 * 7 of the 20 EVs publish a DC figure and all 20 publish power, so two cards in
 * three would have carried a dash in that row — a third of the grid's third row
 * saying nothing. Power is not a consolation either: it is one of the six sorts
 * and one of the filter facets, so it is already a figure this product treats as
 * first-class. Charging speed is on the detail page, in full, alongside the AC
 * figure and the connector standard.
 *
 * A full hybrid gets its own list rather than sharing the plug-in's, and that
 * is the one non-obvious entry. Every full hybrid in the data has a null
 * electricRange, and not because nobody published it — a full hybrid has no
 * electric-only range to publish. A permanently dashed row on all five cars
 * would spend a third of the card saying nothing, so the slot goes to power,
 * which they all have. A dash should mean "this car did not say", not "this
 * field does not apply to anything here".
 *
 * ── Figure and unit ───────────────────────────────────────────────────
 *
 * Separated so the card can set "45.12" at reading size and "kWh" small beside
 * it. A number with its unit at equal weight reads as a sentence; with the unit
 * subordinate it reads as a quantity, which is what somebody comparing four
 * batteries is doing.
 *
 * The unit keeps its published casing — kWh, kW, km, hp, cc — because these are
 * SI symbols. "KWH" would sit more neatly in a row of uppercase labels and
 * would also be wrong, and the labels are uppercased in CSS for exactly that
 * reason: so the values do not have to be.
 *
 * Labels are short on purpose. "DC charging" fits the 256px card at xl; "DC
 * charging speed" wraps, and a wrapped label breaks the row rhythm this whole
 * function exists to hold.
 */
export interface CardSpec {
  label: string
  /**
   * The label for a narrow column rather than a wide row.
   *
   * The card sets its three figures side by side, so each label gets about a
   * third of the content width — 72px at the tightest column in the grid. Four
   * of the six slot labels fit that; "Electric range" and "DC charging" wrap to
   * two lines, and a label that wraps on some cards and not others is the same
   * broken rhythm the long labels were originally chosen to avoid.
   *
   * These are the same words shortened, never different words: "EV range" is
   * the electric-only range, "DC" is the DC charging speed. The full label is
   * what the detail page and the comparison table still use, where there is
   * room to spell it out.
   */
  short: string
  figure: string | null
  unit: string | null
}

/** The three rows a card of each category shows, in the order it shows them. */
type CardSlot = 'battery' | 'range' | 'electricRange' | 'dcCharging' | 'engine' | 'power'

const CARD_SLOTS: Record<CarCategory, [CardSlot, CardSlot, CardSlot]> = {
  EV: ['battery', 'range', 'power'],
  PHEV: ['battery', 'electricRange', 'engine'],
  REEV: ['battery', 'electricRange', 'engine'],
  Hybrid: ['battery', 'engine', 'power'],
}

const SLOT_LABEL: Record<CardSlot, string> = {
  battery: 'Battery',
  range: 'Range',
  electricRange: 'Electric range',
  dcCharging: 'DC charging',
  engine: 'Engine',
  power: 'Power',
}

/** The same labels at a width a third of a card can hold. See CardSpec.short. */
const SLOT_SHORT: Record<CardSlot, string> = {
  battery: 'Battery',
  range: 'Range',
  electricRange: 'EV range',
  dcCharging: 'DC',
  engine: 'Engine',
  power: 'Power',
}

export function cardSpecs(car: Car): CardSpec[] {
  /** A span keeps both ends as one figure — see splitFigure. */
  const span = formatSpan

  /*
    The range unit carries its test cycle when the row states one.

    A range figure means nothing without knowing which cycle produced it. NEDC
    is roughly 20-25% more optimistic than WLTP for the same car, so a card
    reading "510 km" beside one reading "430 km" can be ranking the cycles
    rather than the cars — and this catalogue now has rows where both figures
    exist for one vehicle and only one of them is stored.

    `rangeStandard` was null on every row when this function was written, so
    there was nothing to print. Twenty-five of the forty-eight rows now state a
    cycle, and it goes in the unit rather than the figure: splitFigure takes the
    leading number as the figure and the remainder as the unit, so "510–650 km
    NEDC" renders as a 510–650 figure with "km NEDC" in the lighter weight
    beside it. Rows that state no cycle print "km" exactly as before.
  */
  const cycle = car.rangeStandard ? `${car.rangeUnit} ${car.rangeStandard}` : car.rangeUnit

  const value = (slot: CardSlot): string | null => {
    switch (slot) {
      case 'battery':
        return car.batteryCapacity ? `${car.batteryCapacity} ${car.batteryUnit}` : null
      case 'range':
        return span(car.range, car.rangeMax, cycle)
      case 'electricRange':
        return span(car.electricRange, car.electricRangeMax, cycle)
      case 'dcCharging':
        return car.dcCharging ? `${car.dcCharging} ${car.dcChargingUnit}` : null
      case 'engine':
        return car.engineCapacity ? `${car.engineCapacity} cc` : null
      case 'power':
        return car.power ? `${car.power} ${car.powerUnit}` : null
    }
  }

  return CARD_SLOTS[car.category].map((slot) => {
    const published = value(slot)
    return {
      label: SLOT_LABEL[slot],
      short: SLOT_SHORT[slot],
      ...(published ? splitFigure(published) : { figure: null, unit: null }),
    }
  })
}

/**
 * Splits "61.44 kWh" into its figure and its unit.
 *
 * Ranges survive as one figure ("410–450" + "km"), because the span is the
 * quantity — breaking it apart would print two numbers with no relationship
 * between them. Anything that does not begin with a digit comes back whole as
 * the figure with no unit: a slightly large string is a better failure than a
 * mangled one.
 */
function splitFigure(value: string): { figure: string; unit: string | null } {
  const match = /^([\d.,]+(?:\s*[–-]\s*[\d.,]+)?)\s*(.*)$/.exec(value.trim())
  if (!match?.[1]) return { figure: value, unit: null }
  return {
    figure: match[1].replace(/\s/g, ''),
    unit: match[2]?.trim() || null,
  }
}

/** Every published figure, for the detail page and the comparison. */
export function fullSpecs(car: Car): Array<{ label: string; value: string }> {
  const out: Array<{ label: string; value: string }> = []
  const push = (label: string, value: string | number | null | undefined) => {
    if (value !== null && value !== undefined && value !== '') {
      out.push({ label, value: String(value) })
    }
  }

  const span = formatSpan

  push('Category', car.category)
  push('Price', car.price.display)
  push('Battery capacity', car.batteryCapacity ? `${car.batteryCapacity} ${car.batteryUnit}` : null)
  push('Driving range', span(car.range, car.rangeMax, car.rangeUnit))
  push('Electric range', span(car.electricRange, car.electricRangeMax, car.rangeUnit))
  push('Power', car.power ? `${car.power} ${car.powerUnit}` : null)
  push('Torque', car.torque ? `${car.torque} Nm` : null)
  push('0–100 km/h', zeroToHundred(car))
  push('Top speed', car.topSpeed ? `${car.topSpeed} km/h` : null)
  push('DC charging', car.dcCharging ? `${car.dcCharging} ${car.dcChargingUnit}` : null)
  push('AC charging', car.acCharging ? `${car.acCharging} ${car.acChargingUnit}` : null)
  push('Charging connector', car.connector?.length ? car.connector.join(', ') : null)
  push('Engine capacity', car.engineCapacity ? `${car.engineCapacity} cc` : null)
  push('Seats', car.seats)

  return out
}

// ─── SEO ────────────────────────────────────────────────────

/**
 * Titles and descriptions built from the row.
 *
 * Written here rather than on the page so all of them stay in one shape, and so
 * a car with no battery figure does not end up with a description containing
 * "null kWh".
 */
export function carSeo(car: Car): {
  title: string
  description: string
  ogTitle: string
  ogDescription: string
  canonical: string
} {
  const kind =
    car.category === 'EV'
      ? 'EV'
      : car.category === 'REEV'
        ? 'range-extender'
        : car.category.toLowerCase()

  const facts = [
    car.batteryCapacity ? `${car.batteryCapacity} kWh battery` : null,
    // An EV's range only: on a plug-in the `range` column is the combined
    // figure, and quoting it as "range" beside the electric range overstates it.
    car.category === 'EV' && car.range ? `${car.range} km range` : null,
    car.category !== 'EV' && car.electricRange ? `${car.electricRange} km electric range` : null,
    car.power ? `${car.power} hp` : null,
  ].filter(Boolean)

  /*
    The declared trim is part of the name in every string below.

    It has to be. The figures quoted in the description — battery, range, power —
    are variant-level for an EV, so a title naming only "BYD Seal" while the body
    quotes the Comfort trim's 61.44 kWh is a page claiming those numbers for
    every Seal. That is the same conflation Phase 4.1 was created to stop, and a
    search result is where it would do the most damage: it is the version of the
    page most people see, and the one they never scroll.

    An undeclared row returns its `fullName` unchanged, so 35 of 36 titles,
    descriptions and OG strings are byte-identical to before.
  */
  const name = carDisplayName(car)

  const description = `${name} price in Pakistan: ${car.price.display}. ${
    facts.length > 0 ? `${facts.join(', ')}. ` : ''
  }Full ${kind} specifications, charging and range on plugpk.`

  return {
    title: `${name} Price in Pakistan | ${
      car.category === 'EV' ? 'EV Specifications & Range' : 'Specifications & Electric Range'
    }`,
    description,
    ogTitle: `${name} — ${car.price.display}`,
    ogDescription: description,
    canonical: `/cars/${car.slug}`,
  }
}

// ─── Grouped specifications ─────────────────────────────────

export interface SpecGroup {
  title: string
  rows: Array<{ label: string; value: string }>
}

/**
 * The specifications, in blocks a reader can navigate.
 *
 * fullSpecs() returns one flat list, which is fine for a card but poor for a
 * detail page: fourteen unlabelled rows means scanning all of them to find the
 * charging figure. Grouping puts related numbers together, and — because an
 * empty group is dropped — a PHEV shows an Engine block where an EV shows none,
 * without either page carrying a heading over nothing.
 */
/** Readable powertrain names, for the spec sheet's "Vehicle type" row. */
const CATEGORY_FULL: Record<CarCategory, string> = {
  EV: 'EV (Pure Electric)',
  PHEV: 'PHEV (Plug-in Hybrid)',
  REEV: 'REEV (Range Extender)',
  Hybrid: 'HEV (Hybrid)',
}

/**
 * The window a car's quoted DC charge time covers, e.g. "10–80%".
 *
 * Makers quote from different starting points — most from 10%, Deepal and
 * Chery from 30%, iCaur from 20% — and a 30–80% time printed as 10–80% reads
 * as a car that charges faster than it does. Unset means 10.
 */
export function dcWindow(car: Pick<Car, 'dcChargingFromPct'>): string {
  return `${car.dcChargingFromPct ?? 10}–80%`
}

export function specGroups(car: Car): SpecGroup[] {
  const span = formatSpan

  /** A figure with its unit, or null. Zero is a real value; only null/undefined drop. */
  const q = (value: number | null | undefined, unit: string, dp?: number) =>
    value === null || value === undefined
      ? null
      : `${dp === undefined ? value : value.toFixed(dp)} ${unit}`

  const text = (value: string | null | undefined) => (value && value.trim() ? value.trim() : null)

  /** Pairs before filtering, so a null value can be dropped by value not label. */
  type Draft = { title: string; rows: Array<[string, string | null]> }

  /*
    Six groups, in the order a spec sheet is read: what the car is, what moves
    it, how far it goes, how it refuels, how big it is, and what it costs here.

    Every row is dropped when its value is null, and a group with no rows left is
    dropped whole — so a car nobody has researched shows the four groups it can
    fill rather than thirty empty labels. That is why this is worth doing as data
    instead of prose in `notes`: a table can hide what it does not know.
  */
  const drafts: Draft[] = [
    {
      title: 'Basic information',
      rows: [
        ['Make', car.brand],
        ['Model', car.model],
        ['Variant', text(car.variant)],
        ['Full name', car.fullName],
        ['Model year', car.modelYear ? String(car.modelYear) : null],
        ['Vehicle type', CATEGORY_FULL[car.category]],
        ['Body type', text(car.bodyType)],
      ],
    },
    {
      title: 'Battery & performance',
      rows: [
        [
          'Battery capacity',
          car.batteryCapacity ? `${car.batteryCapacity} ${car.batteryUnit}` : null,
        ],
        ['Battery technology', text(car.batteryTech)],
        ['Motor power', q(car.motorPowerKw, 'kW')],
        ['Horsepower', car.power ? `${car.power} ${car.powerUnit}` : null],
        ['Torque', q(car.torque, 'Nm')],
        ['0–100 km/h', zeroToHundred(car)],
        ['Top speed', q(car.topSpeed, 'km/h')],
        ['Drive type', text(car.driveType)],
      ],
    },
    {
      title: car.category === 'REEV' ? 'Range extender' : 'Engine',
      rows: [['Displacement', q(car.engineCapacity, 'cc')]],
    },
    {
      title: 'Range & efficiency',
      rows: [
        ['Official range', span(car.range, car.rangeMax, car.rangeUnit)],
        ['Range standard', text(car.rangeStandard)],
        ['Electric range', span(car.electricRange, car.electricRangeMax, car.rangeUnit)],
        [
          'Real-world range',
          span(car.realWorldRange, car.realWorldRangeMax, `${car.rangeUnit} (est.)`),
        ],
        [
          'Energy consumption',
          span(car.consumption, car.consumptionMax, 'kWh/100 km (est.)'),
        ],
        ['Fuel consumption', span(car.fuelConsumption, car.fuelConsumptionMax, 'L/100 km')],
      ],
    },
    {
      title: 'Charging',
      rows: [
        ['DC fast charging', car.dcCharging ? `${car.dcCharging} ${car.dcChargingUnit}` : null],
        ['DC charging time', q(car.dcChargingMinutes, `min (${dcWindow(car)})`)],
        ['AC charging', car.acCharging ? `${car.acCharging} ${car.acChargingUnit}` : null],
        ['AC charging time', q(car.acChargingHours, 'h (0–100%)')],
        ['Connector', car.connector?.length ? car.connector.join(', ') : null],
      ],
    },
    {
      title: 'Dimensions',
      rows: [
        ['Length', q(car.lengthMm, 'mm')],
        ['Width', q(car.widthMm, 'mm')],
        ['Height', q(car.heightMm, 'mm')],
        ['Wheelbase', q(car.wheelbaseMm, 'mm')],
        ['Ground clearance', span(car.groundClearanceMm, car.groundClearanceMaxMm, 'mm')],
        ['Boot space', q(car.bootCapacityL, 'L')],
        ['Kerb weight', q(car.kerbWeightKg, 'kg')],
        ['Seats', car.seats ? String(car.seats) : null],
      ],
    },
    {
      title: 'Pakistan market',
      rows: [
        ['Price', car.price.display],
        ['Availability', text(car.availability)],
        ['Official distributor', text(car.distributor)],
        ['Warranty', text(car.warranty)],
      ],
    },
  ]

  return drafts
    .map((draft) => ({
      title: draft.title,
      rows: draft.rows
        .filter((row): row is [string, string] => row[1] !== null)
        .map(([label, value]) => ({ label, value })),
    }))
    .filter((group) => group.rows.length > 0)
}

/**
 * Cars a reader might look at instead of this one.
 *
 * Same powertrain first, then nearest on price, because those are the two axes
 * somebody actually shops along — a PHEV buyer is not cross-shopping a 4-crore
 * EV. Falls back to nearest price across all categories when a category has too
 * few members to fill the row, so the rail is never half empty.
 */
export function getSimilarCars(car: Car, pool: Car[] = cars, limit = 3): Car[] {
  const distance = (other: Car) => Math.abs(other.price.min - car.price.min)
  const others = pool.filter((entry) => entry.id !== car.id)

  const sameCategory = others
    .filter((entry) => entry.category === car.category)
    .sort((a, b) => distance(a) - distance(b))

  if (sameCategory.length >= limit) return sameCategory.slice(0, limit)

  const rest = others
    .filter((entry) => entry.category !== car.category)
    .sort((a, b) => distance(a) - distance(b))

  return [...sameCategory, ...rest].slice(0, limit)
}

/**
 * Ready-made head-to-heads in a car's price range, for "Comparisons in this
 * price range" under the similar cars.
 *
 * Peers are the cars priced within a quarter of this one, closest first, and
 * those not already shown as similar come first so the section adds cars
 * rather than repeating them. The first pair is this car against its closest
 * peer; the rest pair the peers with each other, keeping like with like where
 * the category allows.
 */
export function getPriceRangeComparisons(
  car: Car,
  pool: Car[] = cars,
  alreadyShown: Car[] = [],
  count = 3,
): [Car, Car][] {
  const distance = (other: Car) => Math.abs(other.price.min - car.price.min)
  const inBand = (other: Car) =>
    car.price.min > 0 && Math.abs(other.price.min - car.price.min) <= car.price.min * 0.25
  const shown = new Set(alreadyShown.map((entry) => entry.id))
  const peers = pool
    .filter((entry) => entry.id !== car.id && inBand(entry))
    .sort((a, b) => Number(shown.has(a.id)) - Number(shown.has(b.id)) || distance(a) - distance(b))

  if (peers.length === 0) return []
  // This car's own pair: the first peer of its kind (an EV against an EV), or
  // simply the closest when none is in range.
  const own = Math.max(0, peers.findIndex((entry) => entry.category === car.category))
  const pairs: [Car, Car][] = [[car, peers[own]!]]
  const rest = peers.filter((_, index) => index !== own)
  while (pairs.length < count && rest.length >= 2) {
    const first = rest.shift()!
    // Its partner: the next peer of the same category, else simply the next.
    const index = Math.max(0, rest.findIndex((entry) => entry.category === first.category))
    const [second] = rest.splice(index, 1)
    pairs.push([first, second!])
  }
  return pairs
}

// ─── URL state ──────────────────────────────────────────────

/**
 * Filters, search and sort as query parameters.
 *
 * Without this a filtered view cannot be sent to anybody, bookmarked, or
 * returned to with the back button — the three things a person does after
 * finding a car they like. Kept short and readable (`?q=byd&type=EV&max=15000000`)
 * because these end up in messages people paste to each other.
 *
 * Only non-default values are written, so an untouched page keeps a clean /cars
 * URL rather than a string of empties.
 */
export function filtersToParams(
  query: string,
  filters: CarFilterState,
  sort: CarSort,
): URLSearchParams {
  const params = new URLSearchParams()

  if (query.trim()) params.set('q', query.trim())
  if (filters.categories.length > 0) params.set('type', filters.categories.join(','))
  if (filters.brands.length > 0) params.set('brand', filters.brands.join(','))
  if (filters.connectors.length > 0) params.set('plug', filters.connectors.join(','))
  if (filters.minBattery !== null) params.set('battery', String(filters.minBattery))
  if (filters.minRange !== null) params.set('range', String(filters.minRange))
  if (filters.minPower !== null) params.set('power', String(filters.minPower))
  if (sort !== 'price-asc') params.set('sort', sort)

  return params
}

/**
 * The reverse, tolerant of anything.
 *
 * A URL is user input — hand-edited, truncated by a chat app, or left over from
 * an older version of the page. Unknown brands, bad numbers and a sort key that
 * no longer exists are dropped rather than throwing, so a mangled link still
 * lands on a working page.
 */
export function paramsToFilters(
  params: URLSearchParams,
  /**
   * The catalogue the page actually loaded. Brands, categories and connectors
   * are validated against it, not against the seed: the seed holds a few dozen
   * cars and the database several times that, so a shared /cars?brand= link
   * for a brand that exists only in the database was silently dropped.
   */
  catalogue: Car[] = cars,
): {
  query: string
  filters: CarFilterState
  sort: CarSort
} {
  const list = (key: string) =>
    (params.get(key) ?? '')
      .split(',')
      .map((entry) => entry.trim())
      .filter(Boolean)

  const number = (key: string) => {
    const raw = params.get(key)
    if (raw === null) return null
    const value = Number(raw)
    return Number.isFinite(value) && value > 0 ? value : null
  }

  const validBrands = new Set(getBrands(catalogue))
  const validCategories = new Set(getCategories(catalogue))
  const validConnectors = new Set(getConnectors(catalogue))
  const sortKey = params.get('sort')

  return {
    query: params.get('q') ?? '',
    filters: {
      brands: list('brand').filter((brand) => validBrands.has(brand)),
      categories: list('type').filter((entry): entry is CarCategory =>
        validCategories.has(entry as CarCategory),
      ),
      connectors: list('plug').filter((entry): entry is ConnectorStandard =>
        validConnectors.has(entry as ConnectorStandard),
      ),
      /*
        `max` is not read back.

        The price control was removed from the filter panel, so nothing on the
        page can set or clear priceMax. Honouring the parameter anyway meant a
        /cars?max=… link quietly cut the grid — 28 cars down to 11 in testing —
        with no visible control saying why and no way to undo it short of
        editing the address bar. An invisible filter is worse than no filter.

        priceMax stays on CarFilterState and in filterCars, so restoring a price
        control is a matter of adding the UI back and restoring this line.
      */
      priceMax: null,
      minBattery: number('battery'),
      minRange: number('range'),
      minPower: number('power'),
    },
    sort: sortKey && sortKey in SORT_LABELS ? (sortKey as CarSort) : 'price-asc',
  }
}

// ─── Body style and summary ─────────────────────────────────

/**
 * The body as one word, for the card's meta line: "SUV", "Hatchback".
 *
 * `bodyType` is free text from the source — "Mid-size luxury electric SUV
 * (5-door)" — which is right for the spec sheet and far too long for a line
 * that also carries the brand and the trim. The order matters: a coupe-SUV is
 * an SUV here, and a pickup is checked before anything it might also mention.
 */
export function bodyStyle(car: Car): string | null {
  const body = car.bodyType?.toLowerCase()
  if (!body) return null
  if (body.includes('pickup')) return 'Pickup'
  if (/\bmpv\b|minivan|\bvan\b/.test(body)) return 'MPV'
  if (/microcar|\bkei\b/.test(body)) return 'Microcar'
  if (/\bsuv\b|crossover/.test(body)) return 'SUV'
  if (body.includes('hatch')) return 'Hatchback'
  if (/sedan|saloon|liftback|fastback/.test(body)) return 'Sedan'
  if (/coup[eé]/.test(body)) return 'Coupe'
  if (/wagon|estate/.test(body)) return 'Estate'
  return null
}

/** "Front-wheel drive", only where the row states one layout rather than a choice. */
export function driveLabel(car: Car): string | null {
  const drive = car.driveType?.trim()
  if (!drive) return null
  if (drive.includes('/')) return drive
  if (/^FWD\b/.test(drive)) return 'Front-wheel drive'
  if (/^RWD\b/.test(drive)) return 'Rear-wheel drive'
  if (/^(AWD|4WD)\b/.test(drive)) return 'All-wheel drive'
  return drive
}

/** "an" before a figure read aloud with a vowel: an 8, an 11, an 80. */
const articleFor = (value: number) => (/^(8|11|18)/.test(String(value)) ? 'an' : 'a')

const SUMMARY_KIND: Record<CarCategory, string> = {
  EV: 'all-electric',
  PHEV: 'plug-in hybrid',
  REEV: 'range-extender',
  Hybrid: 'self-charging hybrid',
}

/**
 * A paragraph introducing the car, written from its figures.
 *
 * Every clause is a published number or omitted: no figure is estimated to make
 * a sentence read better, so a sparse row gets a short paragraph rather than a
 * padded one.
 */
export function carSummary(car: Car): string {
  const kind = SUMMARY_KIND[car.category]
  const body = bodyStyle(car)
  const noun = body ? (body === 'SUV' || body === 'MPV' ? body : body.toLowerCase()) : 'car'
  const article = /^[aeiou]/i.test(kind) ? 'an' : 'a'
  const indicative = /\((?:indicative|estimated)\)/i.test(car.price.display)
  const sentences = [
    `The ${carDisplayName(car)} is ${article} ${kind} ${noun} sold in Pakistan from ${formatPkr(car.price.min)}${
      indicative ? ' (indicative)' : ''
    }.`,
  ]

  const drive = car.driveType && !car.driveType.includes('/') ? driveLabel(car) : null
  const wheels =
    drive === 'Front-wheel drive'
      ? 'the front wheels'
      : drive === 'Rear-wheel drive'
        ? 'the rear wheels'
        : drive === 'All-wheel drive'
          ? 'all four wheels'
          : null
  const motor = car.motorPowerKw
    ? `${articleFor(car.motorPowerKw)} ${car.motorPowerKw} kW motor${car.power ? ` making ${car.power} hp` : ''}`
    : car.power
      ? `${car.power} hp`
      : null
  if (car.batteryCapacity && motor) {
    sentences.push(`It pairs ${articleFor(car.batteryCapacity)} ${car.batteryCapacity} kWh battery with ${motor}${wheels ? `, driving ${wheels}` : ''}.`)
  } else if (car.batteryCapacity) {
    sentences.push(`It carries ${articleFor(car.batteryCapacity)} ${car.batteryCapacity} kWh battery.`)
  } else if (motor) {
    sentences.push(`It makes ${car.power ? `${car.power} hp` : motor}${wheels ? `, driving ${wheels}` : ''}.`)
  }

  const reach = formatSpan(electricDistance(car), electricDistanceMax(car), 'km')
  if (reach) {
    const cycle = car.rangeStandard ? ` on the ${car.rangeStandard} cycle` : ''
    sentences.push(
      car.category === 'EV'
        ? `It claims up to ${reach} of range${cycle}.`
        : `It covers up to ${reach} on electricity alone${cycle}.`,
    )
  }

  const seats = car.seats ? `It seats ${car.seats}` : null
  const dc = car.dcCharging ? `charges at up to ${car.dcCharging} kW DC` : null
  if (seats && dc) sentences.push(`${seats} and ${dc}.`)
  else if (seats) sentences.push(`${seats}.`)
  else if (dc) sentences.push(`It ${dc}.`)

  return sentences.join(' ')
}
