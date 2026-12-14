// src/lib/station-key-points.ts

import { CONNECTOR_LABEL } from '@/components/map/filter-options'
import type { ConnectorType, Station } from '@/lib/types'

/**
 * A charger's listing, as a driver wants to read it: a handful of facts.
 *
 * The listed stations were researched from several public sources, and their
 * description is the research note: who listed what, which numbers disagree,
 * when each was checked by phone. That is how the facts were established, and
 * no use to someone deciding whether to drive there. This pulls out the facts
 * (power, plugs, where on the site, hours, price, backup power, drivers who
 * confirmed it, a recent problem report, when it was last checked) and leaves
 * every source and its name behind.
 *
 * The structured fields win where they exist; the note fills in the rest.
 */

export type KeyPointIcon = 'power' | 'plug' | 'where' | 'hours' | 'price' | 'backup' | 'confirmed' | 'checked'

export interface KeyPoint {
  icon: KeyPointIcon
  label: string
  value: string
}

export interface StationKeyPoints {
  points: KeyPoint[]
  /** Something to know before setting off: a reported problem. */
  caution: string | null
}

const DC: readonly ConnectorType[] = ['CCS2', 'CHAdeMO', 'GBT']
const NUMBER_WORDS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 }
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

/** Source names and their web addresses, which never reach the page. */
const SOURCE = /\b(paknev(\.com)?|saraicharge(\.com)?|chargepk(\.com)?|plugshare(\.com)?)\b/i

const rupees = (n: string) => `Rs ${Number(n.replace(/,/g, '')).toLocaleString('en-PK')}`

function plural(n: number, one: string, many = `${one}s`) {
  return `${n} ${n === 1 ? one : many}`
}

/** "At the PSO forecourt in G-13/1": the sentence that says where on the site, without any source. */
function whereOnSite(note: string): string | null {
  const sentences = note.split(/(?<=\.)\s+/)
  const found = sentences.find((s) => /^(At|In|Inside|Beside|Next to|On) /.test(s.trim()) && !SOURCE.test(s))
  if (!found) return null
  const text = found.trim().replace(/\.$/, '')
  return text.length > 140 ? `${text.slice(0, 137).trimEnd()}…` : text
}

/** The latest "9 November 2026" in the note, as "9 Nov 2026". */
function lastChecked(note: string): string | null {
  const re = new RegExp(`\\b(\\d{1,2}) (${MONTHS.join('|')}) (20\\d\\d)\\b`, 'g')
  let best: { t: number; label: string } | null = null
  for (const m of note.matchAll(re)) {
    const month = MONTHS.indexOf(m[2]!)
    const t = Date.UTC(Number(m[3]), month, Number(m[1]))
    if (!best || t > best.t) best = { t, label: `${Number(m[1])} ${m[2]!.slice(0, 3)} ${m[3]}` }
  }
  return best?.label ?? null
}

export function stationKeyPoints(station: Station): StationKeyPoints {
  // An owner's own description (a partner listing) is theirs, not a research
  // note: it is shown as written elsewhere, and only the structured facts here.
  const note = station.businessId ? '' : (station.description ?? '')
  const points: KeyPoint[] = []

  // ── Charging speed
  const maxKw = Math.max(0, ...station.connectors.map((c) => c.maxPowerKw || 0))
  const anyDc = station.connectors.some((c) => DC.includes(c.type))
  if (station.connectors.length > 0) {
    points.push({
      icon: 'power',
      label: anyDc ? 'DC fast charging' : 'AC charging',
      value: maxKw > 0 ? `Up to ${maxKw} kW` : 'Power not confirmed',
    })
  }

  // ── Plugs: how many of each
  const plugs = new Map<string, number>()
  for (const c of station.connectors) {
    const label = CONNECTOR_LABEL[c.type] ?? c.type
    plugs.set(label, (plugs.get(label) ?? 0) + Math.max(1, c.ports || 1))
  }
  if (plugs.size > 0) {
    points.push({
      icon: 'plug',
      label: 'Plugs',
      value: [...plugs].map(([label, n]) => (n > 1 ? `${n} × ${label}` : label)).join(' · '),
    })
  }

  // ── Where on the site
  const where = whereOnSite(note)
  if (where) points.push({ icon: 'where', label: 'Where', value: where })

  // ── Hours
  if (station.operatingHours?.is24Hours || /\bopen 24 hours\b|\b24\/7\b|\bopen around the clock\b/i.test(note)) {
    points.push({ icon: 'hours', label: 'Timings', value: 'Open 24 hours' })
  }

  // ── Price
  const peak = note.match(/Rs\s?([\d,]+)\s?\/\s?kWh in peak/i)
  const flat = note.replace(peak?.[0] ?? '\u0000', '').match(/Rs\s?([\d,]+)\s?\/\s?kWh/i)
  if (station.pricePerKwh) {
    points.push({ icon: 'price', label: 'Price', value: `${rupees(String(station.pricePerKwh))} per kWh` })
  } else if (flat) {
    points.push({ icon: 'price', label: 'Price', value: `${rupees(flat[1]!)} per kWh${peak ? ` · ${rupees(peak[1]!)} at peak times` : ''}` })
  }

  // ── Backup power
  if (/generator backup|backup generator|solar backup/i.test(note)) {
    points.push({ icon: 'backup', label: 'Power cuts', value: /solar/i.test(note) ? 'Solar backup' : 'Generator backup' })
  }

  // ── Drivers who confirmed it working
  const confirmed = note.match(/\b(\d+|one|two|three|four|five|six|seven|eight|nine|ten) drivers? (?:have |has )?confirmed it working/i)
  if (confirmed) {
    const n = Number(confirmed[1]) || NUMBER_WORDS[confirmed[1]!.toLowerCase()] || 1
    points.push({ icon: 'confirmed', label: 'Drivers', value: `Confirmed working by ${plural(n, 'driver')}` })
  }

  // ── When the details were last checked
  const checked = lastChecked(note)
  if (checked) points.push({ icon: 'checked', label: 'Last checked', value: checked })

  // ── A reported problem, said plainly
  let caution: string | null = null
  if (/reported (?:this charger |it )?(?:offline|out of service|not working)/i.test(note)) {
    caution = 'A driver recently reported this charger offline. Call before you go.'
  } else if (/not (?:yet )?fully operational|fully operational only/i.test(note)) {
    caution = 'This charger may not be fully working yet. Call before you go.'
  } else if (/call before you depend/i.test(note)) {
    caution = 'Call before you go: its status could not be confirmed.'
  }

  return { points, caution }
}
