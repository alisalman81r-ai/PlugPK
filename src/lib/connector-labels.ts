// src/lib/connector-labels.ts
import type { ConnectorType } from './types'

/**
 * How a driver reads the socket off the charger, not how the data spells it.
 * A plain module (no icons) so the server — the phone app's API — can use it;
 * components/map/filter-options.ts re-exports it for the UI.
 */
export const CONNECTOR_LABEL: Record<ConnectorType, string> = {
  CCS2: 'CCS2',
  CHAdeMO: 'CHAdeMO',
  Type2: 'Type 2',
  Type1: 'Type 1',
  GBT: 'GB/T',
}
