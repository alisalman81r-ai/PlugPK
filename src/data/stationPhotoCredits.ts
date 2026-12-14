// src/data/stationPhotoCredits.ts
//
// Credits for station photographs that come from somewhere other than the
// station's owner or the plugpk team, keyed by the photo's path.
//
// Empty since 3 December 2026: the 198 photos copied from ChargePK,
// SaraiCharge, Google Maps and Open Charge Map were removed (files, and the
// station rows, by prisma/migrations/20261203120000_remove_copied_station_photos).
// Owners supply their own photos through the portal, and those need no credit.
//
// The map stays so the photo gallery, the admin photo manager and the app
// catalog keep working. Add an entry only for a photo used with its owner's
// permission on condition of a credit, and only as that owner asks.

export interface StationPhotoCredit {
  /** Who the photo is credited to. */
  source: string
  /** The page the credit links to. */
  page: string
}

export const stationPhotoCredits: Record<string, StationPhotoCredit> = {}
