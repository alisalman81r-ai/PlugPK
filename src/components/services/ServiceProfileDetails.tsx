// src/components/services/ServiceProfileDetails.tsx
//
// The researched parts of a provider's detail page: what it supplies and
// installs, where, and the sources every fact was read from. Rendered only
// for listings that carry a profile (EV charger installers & suppliers, EV
// roadside assistance).
//
// "Not stated" is shown as such and never as "No": a provider whose site does
// not mention home installation may still do it.

import { CheckCircle2, ExternalLink, Globe, Phone } from '@/components/ui/icons'
import type { ReactNode } from 'react'

import { Eyebrow, FLABEL } from '@/components/v2/ui'
import { powerRange, providerTypeLabel } from '@/lib/service-profile'
import type { ServiceProfile } from '@/lib/types'
import { cn } from '@/lib/utils'
import { safeHref } from '@/lib/validate'

const yesNo = (v: boolean | null) => (v === true ? 'Yes' : v === false ? 'No' : 'Not stated')

function Spec({ label, children, wide = false }: { label: string; children: ReactNode; wide?: boolean }) {
  return (
    <div className={cn('rounded-[22px] border border-ink/10 bg-white p-5', wide && 'sm:col-span-2')}>
      <dt className={FLABEL}>{label}</dt>
      <dd className="mt-2 text-[15px] font-semibold leading-snug text-ink">{children}</dd>
    </div>
  )
}

const muted = <span className="font-normal text-muted">Not stated</span>

/** Main column: services, equipment, coverage, and the notes. */
export function ServiceProfileSections({ profile, roadside }: { profile: ServiceProfile; roadside: boolean }) {
  const power = powerRange(profile.powerKw)
  return (
    <>
      <section className="mt-10 border-t border-ink/10 pt-10">
        <Eyebrow>Services offered</Eyebrow>
        {profile.providerTypes.length ? (
          <ul className="grid gap-2.5 sm:grid-cols-2">
            {profile.providerTypes.map((type) => (
              <li key={type} className="flex items-center gap-3 rounded-2xl border border-ink/10 bg-white px-4 py-3">
                <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-volt-tint text-volt-ink">
                  <CheckCircle2 size={16} aria-hidden="true" />
                </span>
                <span className="text-[15px] font-medium text-ink">{providerTypeLabel(type)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-muted">Not stated by the provider.</p>
        )}
      </section>

      <section className="mt-10 border-t border-ink/10 pt-10">
        <Eyebrow>{roadside ? 'Roadside details' : 'Chargers and installation'}</Eyebrow>
        <dl className="grid gap-3 sm:grid-cols-2">
          {roadside ? (
            <>
              <Spec label="Electric vehicles">
                {profile.evCompatible === 'confirmed' ? 'EV handling confirmed by the provider' : 'Needs confirmation: ask for a flatbed and EV handling before booking'}
              </Spec>
              <Spec label="24/7">{profile.is247 ? 'Yes (as stated by the provider)' : yesNo(profile.is247)}</Spec>
            </>
          ) : (
            <>
              <Spec label="Charger types">{profile.chargerTypes.length ? profile.chargerTypes.join(' · ') : muted}</Spec>
              <Spec label="Power">{power || muted}</Spec>
              <Spec label="Home installation">{yesNo(profile.homeInstall)}</Spec>
              <Spec label="Commercial installation">{yesNo(profile.commercialInstall)}</Spec>
              <Spec label="Connectors" wide>
                {profile.connectors.length ? profile.connectors.join(' · ') : muted}
              </Spec>
              {profile.chargerBrands.length ? (
                <Spec label="Brands listed" wide>
                  {profile.chargerBrands.join(', ')}
                </Spec>
              ) : null}
              {profile.chargerModels.length ? (
                <Spec label="Models listed" wide>
                  <ul className="grid gap-1">
                    {profile.chargerModels.map((m) => (
                      <li key={m}>{m}</li>
                    ))}
                  </ul>
                </Spec>
              ) : null}
            </>
          )}
          <Spec label="Coverage" wide>
            {profile.coverageCities.length ? profile.coverageCities.join(', ') : muted}
          </Spec>
          {profile.warranty ? (
            <Spec label="Warranty" wide>
              {profile.warranty}
            </Spec>
          ) : null}
        </dl>
      </section>
    </>
  )
}

/** Main column, last: where every fact came from. */
export function ServiceSources({ profile }: { profile: ServiceProfile }) {
  // Where the details came from. No verification label here: the only
  // Verified claim on a service is the plugpk team's own switch in the admin.
  return (
    <section className="mt-10 border-t border-ink/10 pt-10">
      <Eyebrow>Sources</Eyebrow>
      <div className="rounded-[22px] border border-ink/10 bg-white p-5">
        <p className="m-0 text-[15px] text-muted">Where the details on this page came from.</p>
        {profile.notes ? <p className="mt-4 text-[15px] leading-relaxed text-muted">{profile.notes}</p> : null}
        <ul className="mt-4 grid gap-2">
          {profile.sources.map((source) => {
            const href = safeHref(source.url)
            return href ? (
              <li key={source.url}>
                <a
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer nofollow"
                  className="inline-flex min-h-[44px] items-center gap-2 font-medium text-ink underline decoration-volt decoration-2 underline-offset-4 [overflow-wrap:anywhere]"
                >
                  <ExternalLink size={15} className="shrink-0" aria-hidden="true" />
                  {source.label}
                </a>
              </li>
            ) : null
          })}
        </ul>
        {profile.researchedOn ? (
          <p className="mt-3 font-mono text-xs uppercase tracking-[0.08em] text-muted">Checked {profile.researchedOn}</p>
        ) : null}
        <p className="mt-3 text-sm text-muted">Details can change. Confirm prices, stock and availability with the provider.</p>
      </div>
    </section>
  )
}

/** Sidebar rows: further phone numbers and the social pages. */
export function ProfileContactRows({
  profile,
  Row,
}: {
  profile: ServiceProfile
  Row: (props: { icon: typeof Phone; label: string; children: ReactNode }) => JSX.Element
}) {
  const socials = [
    ['Facebook', profile.facebook],
    ['Instagram', profile.instagram],
    ['LinkedIn', profile.linkedin],
  ] as const
  return (
    <>
      {profile.otherPhones.length ? (
        <Row icon={Phone} label="Other numbers">
          <span className="grid gap-0.5 font-mono font-medium">
            {profile.otherPhones.map((p) => (
              <span key={p}>{p}</span>
            ))}
          </span>
        </Row>
      ) : null}
      {socials.map(([label, url]) => {
        const href = safeHref(url)
        return href ? (
          <Row key={label} icon={Globe} label={label}>
            <a href={href} target="_blank" rel="noopener noreferrer" className="underline decoration-volt decoration-2 underline-offset-4">
              {href.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')}
            </a>
          </Row>
        ) : null
      })}
    </>
  )
}

/** A small map for a listing with a real pin (OpenStreetMap, no key, no tracking cookies). */
export function ServicePinMap({ lat, lng, name }: { lat: number; lng: number; name: string }) {
  const d = 0.006
  const src = `https://www.openstreetmap.org/export/embed.html?bbox=${lng - d},${lat - d / 1.6},${lng + d},${lat + d / 1.6}&layer=mapnik&marker=${lat},${lng}`
  return (
    <iframe
      title={`Map of ${name}`}
      src={src}
      loading="lazy"
      referrerPolicy="no-referrer"
      className="mt-4 aspect-[4/3] w-full rounded-[18px] border border-ink/10 bg-stone"
    />
  )
}
