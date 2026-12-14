// src/lib/app-portal/business-manage.ts
import 'server-only'

import { BOOKINGS_LIVE } from '@/lib/bookings-live'
import { listingHref } from '@/components/business/listing-state'
import { karachiNow, MAX_PAYOUT_ACCOUNTS, PAYOUT_METHOD_LABEL, PAYOUT_METHODS } from '@/lib/charger-host'
import { FAULT_LABEL, FAULT_STATUS_LABEL, OPEN_FAULT_STATUSES, type FaultStatus } from '@/lib/charger-status'
import { CLOSURE_LABEL, describeClosure } from '@/lib/closures'
import { ANALYTICS_RANGES, getBookingAnalytics, type AnalyticsRange } from '@/lib/db/booking-analytics'
import type { OwnerPortal } from '@/lib/db/business-queries'
import { prisma } from '@/lib/db/client'
import { getOpenClosures } from '@/lib/db/closure-queries'
import { updateFaultReport } from '@/lib/db/fault-actions'
import { getBusinessFaults } from '@/lib/db/fault-queries'
import { deletePayoutAccount, savePayoutAccount, setChargerLiveStatus } from '@/lib/db/host-actions'
import { getHostSettings, getPayoutAccounts, getPricing } from '@/lib/db/host-queries'
import { savePricing } from '@/lib/db/pricing-actions'
import { getBusinessAnalytics, getReviewsForBusiness } from '@/lib/db/queries'
import { addClosure, removeClosure, saveWeeklyHours } from '@/lib/db/schedule-actions'
import { getCurrentUser } from '@/lib/db/session-actions'
import { acceptInvite, inviteOperator, removeOperator, renewInvite, updateOperator } from '@/lib/db/team-actions'
import { getInvite, getTeamPage } from '@/lib/db/team-queries'
import { GRACE_OPTIONS, MAX_TIME_PRICES, SAMPLE_KWH } from '@/lib/pricing'
import {
  cleanPermissions,
  describePermissions,
  OWNER_ONLY_INFO,
  PERMISSION_INFO,
  ROLE_PRESETS,
  TEAM_PERMISSIONS,
  VISIBLE_PERMISSIONS,
} from '@/lib/team-permissions'
import { formatRelativeTime } from '@/lib/utils'
import { DAY_LABEL, DEFAULT_WEEK, WEEK_DAYS } from '@/lib/weekly-hours'

import { fileFromDataUrl, id, num, str, type Body } from './request'

/**
 * The listing's management screens in the phone app — Opening hours, Pricing,
 * Payout accounts, Team and an operator's invite (manage/*.dart), Reviews,
 * Analytics and Fault reports (host/*.dart) — and the changes made there.
 *
 * Reads are what the matching business/* pages hand their components
 * (ScheduleManager, PricingManager, PayoutAccountsManager, TeamManager,
 * BusinessReviews, BookingAnalyticsPanel + BusinessAnalytics, FaultList),
 * with the figures those components work out in the browser worked out here.
 * Every change goes through the website's own server action, which checks the
 * account's permission on the listing itself.
 */

const lead = (portal: OwnerPortal) => ({ id: portal.listing.id, name: portal.listing.businessName })

// ─── Opening hours (business/schedule) ───────────────────────────────────

export async function businessSchedule(portal: OwnerPortal) {
  const closures = await getOpenClosures(portal.listing.id)
  return {
    ok: true,
    listing: lead(portal),
    week: portal.listing.weeklyHours,
    defaultWeek: DEFAULT_WEEK,
    days: WEEK_DAYS.map((key) => ({ key, label: DAY_LABEL[key] })),
    closures: closures.map((closure) => ({
      id: closure.id,
      kind: closure.kind,
      kindLabel: CLOSURE_LABEL[closure.kind],
      when: describeClosure(closure),
      note: closure.note ?? '',
      createdByName: closure.createdByName,
      running: closure.running,
    })),
    today: karachiNow().date,
  }
}

// ─── Pricing (business/pricing) ──────────────────────────────────────────

export async function businessPricing(portal: OwnerPortal) {
  const [settings, extras] = await Promise.all([getHostSettings(portal.listing.id), getPricing(portal.listing.id)])
  return {
    ok: true,
    listing: lead(portal),
    pricePerKwh: settings.pricePerKwh,
    // Kept even while bookings are off: the app sends them back on save, so a stored advance is never wiped.
    bookingFee: settings.bookingFee,
    extras,
    bookingsLive: BOOKINGS_LIVE,
    tomorrow: new Date(Date.parse(`${karachiNow().date}T00:00:00Z`) + 86400000).toISOString().slice(0, 10),
    maxTimePrices: MAX_TIME_PRICES,
    graceOptions: GRACE_OPTIONS,
    sampleKwh: SAMPLE_KWH,
  }
}

// ─── Payout accounts (business/payouts) ──────────────────────────────────

export async function businessPayouts(portal: OwnerPortal) {
  const { listing, listings } = portal
  const [accounts, settings, qrs] = await Promise.all([
    getPayoutAccounts(listing.id),
    getHostSettings(listing.id),
    // The QR image itself: the website shows it from /api/payout-qr behind the
    // browser's cookie, which an image in the app would not send.
    prisma.payoutAccount.findMany({ where: { businessId: listing.id, qrMime: { not: null } }, select: { id: true, qrMime: true, qrBytes: true } }),
  ])
  const qrById = new Map(
    qrs.filter((row) => row.qrMime && row.qrBytes).map((row) => [row.id, `data:${row.qrMime};base64,${Buffer.from(row.qrBytes!).toString('base64')}`]),
  )
  return {
    ok: true,
    listing: lead(portal),
    accounts: accounts.map((account) => ({
      id: account.id,
      method: account.method,
      provider: account.provider ?? '',
      accountTitle: account.accountTitle,
      accountNumber: account.accountNumber,
      iban: account.iban ?? '',
      qr: qrById.get(account.id) ?? null,
      hasQr: account.hasQr,
    })),
    methods: PAYOUT_METHODS.map((value) => ({ value, label: PAYOUT_METHOD_LABEL[value] })),
    max: MAX_PAYOUT_ACCOUNTS,
    bookingEnabled: settings.bookingEnabled,
    bookingsHref: listingHref('/business/bookings', listing.id, listings.length),
  }
}

// ─── Team (business/team) ────────────────────────────────────────────────

export async function businessTeam(portal: OwnerPortal) {
  const team = await getTeamPage(portal.user.id)
  return {
    ok: true,
    listing: lead(portal),
    members: team.members.map((member) => ({ ...member, describe: describePermissions(member.permissions) })),
    listings: team.listings,
    presets: ROLE_PRESETS,
    permissions: VISIBLE_PERMISSIONS.map((key) => ({ key, label: PERMISSION_INFO[key].label, hint: PERMISSION_INFO[key].hint })),
    ownerOnly: Object.values(OWNER_ONLY_INFO),
    activity: team.activity,
  }
}

/** `businessInvite`: business/invite/[token]/page.tsx. Answers signed out too, with signedIn: false. */
export async function businessInvite(token: string) {
  const [invite, user] = await Promise.all([getInvite(token), getCurrentUser()])
  if (invite.state !== 'open') {
    return { ok: true, state: invite.state, ownerName: invite.state === 'expired' ? invite.ownerName : '' }
  }
  return {
    ok: true,
    state: 'open',
    ownerName: invite.ownerName,
    stations: invite.allListings
      ? 'all of their stations'
      : invite.listingNames.length === 1
        ? invite.listingNames[0]
        : `${invite.listingNames.length} stations: ${invite.listingNames.join(', ')}`,
    name: invite.name,
    email: invite.email,
    manage: describePermissions(invite.permissions),
    ownerOnly: Object.values(OWNER_ONLY_INFO).join(', '),
    signedIn: user !== null,
    wrongAccount: user !== null && user.email.toLowerCase() !== invite.email.toLowerCase(),
    userEmail: user?.email ?? '',
  }
}

// ─── Reviews (business/reviews, BusinessReviews) ─────────────────────────

export async function businessReviews(portal: OwnerPortal) {
  const { listing } = portal
  const reviews = await getReviewsForBusiness(listing.id)
  const isLive = listing.status === 'approved'
  const total = reviews.length
  const average = total === 0 ? 0 : Math.round((reviews.reduce((sum, r) => sum + r.rating, 0) / total) * 10) / 10
  const now = Date.now()
  const happy = reviews.filter((review) => review.rating >= 4).length
  const recent = reviews.filter((review) => now - new Date(review.date).getTime() < 30 * 86400000).length
  const latest = total ? reviews.reduce((a, b) => (new Date(a.date) > new Date(b.date) ? a : b)) : null
  return {
    ok: true,
    listing: lead(portal),
    total,
    isLive,
    listingHref: isLive ? `/station/${listing.id}` : null,
    reviews: reviews.map((review) => ({
      rating: review.rating,
      comment: review.comment,
      userName: review.userName,
      userAvatar: review.userAvatar ?? '',
      ago: formatRelativeTime(review.date),
    })),
    spread: [5, 4, 3, 2, 1].map((score) => ({ score, count: reviews.filter((review) => review.rating === score).length })),
    average: average.toFixed(1),
    averageValue: average,
    figures: latest
      ? [
          { label: 'Four stars or more', value: `${Math.round((happy / total) * 100)}%` },
          { label: 'In the last 30 days', value: String(recent) },
          { label: 'Latest review', value: formatRelativeTime(latest.date) },
        ]
      : [],
  }
}

// ─── Analytics (business/analytics, BookingAnalyticsPanel) ───────────────

const hourLabel = (hour: number) => (hour === 0 ? '12am' : hour < 12 ? `${hour}am` : hour === 12 ? '12pm' : `${hour - 12}pm`)

export async function businessAnalytics(portal: OwnerPortal, daysParam: string | undefined) {
  const { listing } = portal
  const wanted = Number(daysParam)
  const days: AnalyticsRange = (ANALYTICS_RANGES as readonly number[]).includes(wanted) ? (wanted as AnalyticsRange) : 30
  const [stats, data] = await Promise.all([getBusinessAnalytics(listing.id), getBookingAnalytics(listing.id, days)])

  const peak = Math.max(...data.byHour, 0)
  const topHours = data.byHour
    .map((count, hour) => ({ hour, count }))
    .filter((item) => item.count > 0)
    .sort((a, b) => b.count - a.count)
    .slice(0, 3)
  const busiestDay = WEEK_DAYS.reduce((best, day) => (data.byWeekday[day] > data.byWeekday[best] ? day : best), WEEK_DAYS[0])
  const dayPeak = Math.max(...WEEK_DAYS.map((day) => data.byWeekday[day]), 0)

  return {
    ok: true,
    listing: lead(portal),
    isLive: listing.status === 'approved',
    bookingsLive: BOOKINGS_LIVE,
    ranges: ANALYTICS_RANGES,
    bookings: {
      lead: `The last ${data.days} days, counted from your bookings. Revenue is an estimate at the prices each booking was made on.`,
      days: data.days,
      kpis: [
        {
          icon: 'calok',
          label: 'Bookings',
          value: data.totals.bookings,
          note: `${data.totals.completed} completed · ${data.totals.noShows} no-show${data.totals.noShows === 1 ? '' : 's'} · ${data.totals.cancelled} cancelled`,
          lit: true,
        },
        {
          icon: 'pulse',
          label: 'Charger utilisation',
          value: data.utilisation === null ? null : Math.round(data.utilisation * 1000) / 10,
          decimals: 1,
          suffix: '%',
          ring: data.utilisation ?? 0,
          note:
            data.utilisation === null
              ? 'Set opening hours to measure it'
              : `${Math.round(data.bookedMinutes / 60)} h booked of ${Math.round(data.openMinutes / 60)} h open × ${data.ports} port${data.ports === 1 ? '' : 's'}`,
        },
        {
          icon: 'bolt',
          label: 'Energy sold',
          value: data.energyKwh,
          decimals: 1,
          suffix: ' kWh',
          note: `${data.totals.served} charge${data.totals.served === 1 ? '' : 's'} served`,
        },
        {
          icon: 'trend',
          label: 'Estimated revenue',
          value: data.revenue,
          suffix: ' PKR',
          note: `PKR ${data.advances.toLocaleString('en-PK')} of it already paid as advances`,
        },
      ],
      empty: data.totals.bookings === 0,
      peakHours: topHours.length ? `Busiest: ${topHours.map((item) => hourLabel(item.hour)).join(', ')}` : 'When bookings start',
      busiestDays: dayPeak ? `${DAY_LABEL[busiestDay]} is your busiest day` : 'By day of the week',
      byHour: data.byHour.map((count, hour) => ({ label: hourLabel(hour), count, peak: count === peak && peak > 0 })),
      byWeekday: WEEK_DAYS.map((day) => ({
        label: DAY_LABEL[day].slice(0, 3),
        count: data.byWeekday[day],
        busiest: day === busiestDay && dayPeak > 0,
      })),
    },
    listingStats: stats,
  }
}

// ─── Fault reports (business/faults, FaultList) ──────────────────────────

export async function businessFaults(portal: OwnerPortal) {
  const faults = await getBusinessFaults(portal.listing.id)
  const fresh = faults.filter((fault) => fault.status === 'open').length
  const looking = faults.filter((fault) => fault.status === 'acknowledged').length
  const fixed = faults.filter((fault) => fault.status === 'resolved').length
  return {
    ok: true,
    listing: lead(portal),
    subtitle: fresh + looking > 0 ? `${fresh + looking} open` : 'Problems drivers report with your chargers',
    stats: [
      { label: 'New', value: fresh, sub: fresh > 0 ? 'Not looked at yet' : 'Nothing new', dot: fresh > 0 ? 'warn' : null, lit: fresh > 0 },
      { label: 'Being looked at', value: looking, sub: 'You said you are on it', dot: looking > 0 ? 'blue' : null },
      { label: 'Fixed', value: fixed, sub: 'Closed with a note to the driver', dot: 'ok' },
    ],
    faults: faults.map((fault) => ({
      id: fault.id,
      status: fault.status,
      statusLabel: FAULT_STATUS_LABEL[fault.status],
      isOpen: OPEN_FAULT_STATUSES.includes(fault.status),
      chargerId: fault.chargerId,
      chargerLabel: fault.chargerLabel,
      categoryLabel: FAULT_LABEL[fault.category as keyof typeof FAULT_LABEL] ?? fault.category,
      note: fault.note ?? '',
      reported: `Reported ${formatRelativeTime(fault.createdAt)} by ${fault.reporter.name} ·`,
      email: fault.reporter.email,
      hostNote: fault.hostNote ?? '',
      closed: fault.resolvedAt ? `Closed ${formatRelativeTime(fault.resolvedAt)}` : '',
    })),
  }
}

// ─── Changes ─────────────────────────────────────────────────────────────

const obj = (value: unknown): Body => (value && typeof value === 'object' && !Array.isArray(value) ? (value as Body) : {})
const ids = (value: unknown, max = 50) => (Array.isArray(value) ? value.slice(0, max).map((item) => id(item)).filter(Boolean) : [])
const intOrNull = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) ? Math.round(value) : null)

/** The operator form (TeamManager), as inviteOperator / updateOperator take it. */
function operatorFields(body: Body) {
  const fields = obj(body.fields)
  return {
    name: str(fields.name, 120),
    email: str(fields.email, 254),
    permissions: cleanPermissions(fields.permissions),
    allListings: fields.allListings === true,
    listingIds: ids(fields.listingIds),
  }
}

/** `payouts.save`: the account form, as PayoutAccountsManager posts it to savePayoutAccount. */
async function savePayout(body: Body) {
  const fields = obj(body.fields)
  const form = new FormData()
  if (body.id) form.set('id', id(body.id))
  for (const [key, max] of [['method', 20], ['provider', 80], ['accountTitle', 120], ['accountNumber', 60], ['iban', 60]] as const) {
    form.set(key, str(fields[key], max))
  }
  if (body.qr) {
    const file = fileFromDataUrl(str(body.qr, 3_000_000), str(body.qrName, 100) || 'qr')
    if (!file) return { ok: false, message: 'That QR image could not be used. Use a JPEG, PNG or WebP image up to 2 MB.' }
    form.set('qr', file)
  }
  return savePayoutAccount(id(body.listing), form)
}

/** `pricing.save`: PricingManager's values, as it sends them to savePricing. */
function savePrices(body: Body) {
  const pricing = obj(body.pricing)
  return savePricing(id(body.listing), {
    pricePerKwh: intOrNull(pricing.pricePerKwh),
    bookingFee: num(pricing.bookingFee),
    minimumCharge: num(pricing.minimumCharge),
    idleFeePerMinute: num(pricing.idleFeePerMinute),
    idleGraceMinutes: num(pricing.idleGraceMinutes),
    timePrices: (Array.isArray(pricing.timePrices) ? pricing.timePrices.slice(0, MAX_TIME_PRICES + 1) : []).map((raw) => {
      const window = obj(raw)
      return { label: str(window.label, 40), from: str(window.from, 5), to: str(window.to, 5), pricePerKwh: num(window.pricePerKwh) }
    }),
    nextPricePerKwh: intOrNull(pricing.nextPricePerKwh),
    nextPriceFrom: typeof pricing.nextPriceFrom === 'string' ? str(pricing.nextPriceFrom, 10) : null,
  })
}

export const MANAGE_ACTIONS: Record<string, (body: Body) => Promise<unknown>> = {
  'schedule.hours': (body) => saveWeeklyHours(id(body.listing), obj(body.week)),
  'schedule.addClosure': (body) => {
    const fields = obj(body.fields)
    return addClosure(id(body.listing), {
      kind: str(fields.kind, 20),
      fromDate: str(fields.fromDate, 10),
      ...(fields.toDate ? { toDate: str(fields.toDate, 10) } : {}),
      ...(fields.startTime ? { startTime: str(fields.startTime, 5) } : {}),
      ...(fields.endTime ? { endTime: str(fields.endTime, 5) } : {}),
      note: str(fields.note, 120),
    })
  },
  'schedule.removeClosure': (body) => removeClosure(id(body.listing), id(body.closure)),
  'pricing.save': savePrices,
  'payouts.save': savePayout,
  'payouts.delete': (body) => deletePayoutAccount(id(body.listing), id(body.id)),
  'team.invite': (body) => inviteOperator(operatorFields(body)),
  'team.update': (body) => updateOperator(id(body.member), operatorFields(body)),
  'team.remove': (body) => removeOperator(id(body.member)),
  'team.renew': (body) => renewInvite(id(body.member)),
  'invite.accept': (body) => acceptInvite(str(body.token, 200)),
  'fault.update': (body) => updateFaultReport(id(body.id), str(body.status, 20) as FaultStatus, str(body.note, 300)),
  // FaultList's "Mark out of service": the charger's live status, as the status board sets it.
  'fault.outOfService': (body) => setChargerLiveStatus(id(body.listing), str(body.chargerId, 60), 'out-of-service'),
}
