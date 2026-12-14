// src/components/station/ChargerSpecCard.tsx
import { CONNECTOR_LABEL } from '@/components/map/filter-options'
import type { Connector } from '@/lib/types'
import { cn, getConnectorConfig } from '@/lib/utils'

import { ChargerLive } from './ChargerLive'

export interface ChargerSpecCardProps {
  connector: Connector
  index: number
  /** "station:<id>" or "business:<id>": where its status and reports belong. */
  venue: string
  /** False on a sample listing, which is not a real site to report on. */
  reportable?: boolean
}

/*
  Status is what the host last reported, or Reserved while a confirmed booking
  runs — always with who said it and when (ChargerLive). plugpk has no live
  connection to the charging hardware, so no port is ever shown as free on a
  guess, and "Not reported" is what a charger with no recent word says.
*/

/** Short abbreviation shown in the icon box. */
const CURRENT_ABBREVIATION: Record<Connector['type'], string> = {
  CCS2: 'DC',
  CHAdeMO: 'DC',
  Type2: 'AC',
  GBT: 'DC',
  Type1: 'AC',
}

function Spec({ label, value, unit, small = false }: { label: string; value: string; unit?: string; small?: boolean }) {
  return (
    <div className="rounded-[18px] border border-ink/10 bg-white px-4 py-3.5">
      <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">
        {label}
      </p>
      <p
        className={cn(
          'mt-2 font-mono font-semibold leading-none tabular-nums',
          small ? 'text-[17px] text-muted' : 'text-[28px] text-ink',
        )}
      >
        {value}
        {unit ? <span className="ml-1.5 font-mono text-sm font-medium text-muted">{unit}</span> : null}
      </p>
    </div>
  )
}

export function ChargerSpecCard({ connector, index, venue, reportable = true }: ChargerSpecCardProps) {
  const config = getConnectorConfig(connector.type)

  return (
    <div className="relative overflow-hidden rounded-[22px] border border-ink/10 bg-paper p-4 sm:p-6">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <span className="flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-2xl bg-ink">
            <span className="font-mono text-sm font-bold text-volt">
              {CURRENT_ABBREVIATION[connector.type]}
            </span>
          </span>

          <div>
            <div className="flex items-center gap-2">
              <span className="font-display text-[22px] leading-none text-ink">{CONNECTOR_LABEL[connector.type] ?? connector.type}</span>
              <span className="font-mono text-xs text-muted">#{index + 1}</span>
            </div>
            <p className="mt-1.5 text-sm text-muted">{config.description}</p>
          </div>
        </div>

        <ChargerLive
          venue={venue}
          connectorId={connector.id}
          initial={connector.live}
          chargerName={`Charger ${index + 1} · ${CONNECTOR_LABEL[connector.type] ?? connector.type}${connector.maxPowerKw > 0 ? ` · ${connector.maxPowerKw} kW` : ''}`}
          reportable={reportable}
        />
      </div>

      {/* Zero is how an unpublished figure is stored: an imported listing that
          gave no power or no port count. Shown as such, never as "0 kW". */}
      <div className="mb-5 grid grid-cols-2 gap-3 sm:max-w-[420px]">
        {connector.maxPowerKw > 0 ? (
          <Spec label="Max Power" value={String(connector.maxPowerKw)} unit="kW" />
        ) : (
          <Spec label="Max Power" value="Not stated" small />
        )}
        {connector.ports > 0 ? (
          <Spec label="Ports" value={String(connector.ports)} unit="installed" />
        ) : (
          <Spec label="Ports" value="Not stated" small />
        )}
      </div>

      <div>
        <p className="mb-3 font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">
          Compatible with
        </p>

        {connector.compatibleVehicles.length > 0 ? (
          <div className="flex flex-wrap gap-2">
            {connector.compatibleVehicles.map((vehicle) => (
              <span
                key={vehicle}
                className="inline-flex h-8 items-center rounded-full border border-ink/10 bg-white px-3 text-sm font-medium text-ink"
              >
                {vehicle}
              </span>
            ))}
          </div>
        ) : (
          // No list was given for this charger. "Most EVs" was a claim; the socket
          // is what decides it, so that is what is said.
          <p className="text-sm text-muted">Any car with a {CONNECTOR_LABEL[connector.type] ?? connector.type} socket</p>
        )}
      </div>
    </div>
  )
}
