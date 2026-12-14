// src/lib/db/fault-queries.ts
import 'server-only'

import { OPEN_FAULT_STATUSES, type FaultCategory, type FaultStatus } from '@/lib/charger-status'

import { prisma } from './client'

/**
 * Reads for driver fault reports: a host's own, the team's view across every
 * listing, and a driver's own reports with what became of them. The
 * reporter's email is shown only to whoever runs the charger, so they can ask
 * a follow-up question.
 */

export interface FaultView {
  id: string
  chargerId: string
  chargerLabel: string
  category: FaultCategory
  note: string | null
  status: FaultStatus
  hostNote: string | null
  createdAt: string
  resolvedAt: string | null
}

export interface HostFaultView extends FaultView {
  reporter: { name: string; email: string }
  /** Set on the team's list, where reports from every listing share one page. */
  listing?: { name: string; href: string; kind: 'station' | 'business' }
}

const FAULT_SELECT = {
  id: true,
  chargerId: true,
  chargerLabel: true,
  category: true,
  note: true,
  status: true,
  hostNote: true,
  createdAt: true,
  resolvedAt: true,
} as const

type Row = {
  id: string
  chargerId: string
  chargerLabel: string
  category: string
  note: string | null
  status: string
  hostNote: string | null
  createdAt: Date
  resolvedAt: Date | null
}

const toView = (row: Row): FaultView => ({
  ...row,
  category: row.category as FaultCategory,
  status: row.status as FaultStatus,
  createdAt: row.createdAt.toISOString(),
  resolvedAt: row.resolvedAt?.toISOString() ?? null,
})

/** Open reports first (newest first), then the last closed ones. */
function order<T extends FaultView>(rows: T[]): T[] {
  const open = rows.filter((row) => OPEN_FAULT_STATUSES.includes(row.status))
  const closed = rows.filter((row) => !OPEN_FAULT_STATUSES.includes(row.status))
  return [...open, ...closed]
}

export async function getBusinessFaults(businessId: string): Promise<HostFaultView[]> {
  const rows = await prisma.chargerFaultReport.findMany({
    where: { businessId },
    orderBy: { createdAt: 'desc' },
    take: 200,
    select: { ...FAULT_SELECT, user: { select: { name: true, email: true } } },
  })
  return order(rows.map((row) => ({ ...toView(row), reporter: row.user })))
}

/** Open reports per listing, for badges in the portal. */
export async function countOpenFaults(businessId: string): Promise<number> {
  return prisma.chargerFaultReport.count({ where: { businessId, status: { in: OPEN_FAULT_STATUSES } } })
}

/** Every report, for the team: its own stations and partners' listings. */
export async function getAllFaults(scope: 'stations' | 'all'): Promise<HostFaultView[]> {
  const rows = await prisma.chargerFaultReport.findMany({
    where: scope === 'stations' ? { stationId: { not: null } } : {},
    orderBy: { createdAt: 'desc' },
    take: 300,
    select: {
      ...FAULT_SELECT,
      user: { select: { name: true, email: true } },
      station: { select: { name: true, slug: true } },
      business: { select: { id: true, businessName: true } },
    },
  })
  return order(
    rows.map((row) => ({
      ...toView(row),
      reporter: row.user,
      listing: row.station
        ? { name: row.station.name, href: `/station/${row.station.slug}`, kind: 'station' as const }
        : { name: row.business?.businessName ?? 'Partner listing', href: `/station/${row.business?.id ?? ''}`, kind: 'business' as const },
    })),
  )
}

export interface MyFaultView extends FaultView {
  listingName: string
  listingHref: string
}

export async function getMyFaults(userId: string): Promise<MyFaultView[]> {
  const rows = await prisma.chargerFaultReport.findMany({
    where: { userId },
    orderBy: { createdAt: 'desc' },
    take: 50,
    select: { ...FAULT_SELECT, station: { select: { name: true, slug: true } }, business: { select: { id: true, businessName: true } } },
  })
  return rows.map((row) => ({
    ...toView(row),
    listingName: row.station?.name ?? row.business?.businessName ?? 'Charger',
    listingHref: row.station ? `/station/${row.station.slug}` : `/station/${row.business?.id ?? ''}`,
  }))
}
