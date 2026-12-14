// src/components/admin/ServiceForm.tsx
'use client'

import { Loader2 } from '@/components/ui/icons'
import { useRouter } from 'next/navigation'
import * as React from 'react'

import { LocationPicker } from '@/components/business/LocationPicker'
import { HoursFields } from '@/components/services/HoursFields'
import { cityOptions, SERVICE_CATEGORY_KEYS, SERVICE_CATEGORY_META } from '@/lib/constants'
import type { EVService } from '@/lib/types'
import { cn } from '@/lib/utils'

import { useAdminToast } from './AdminToast'
import { FGRID, FieldSelect, Fld, FORM_ACTS, FORM_COL, FormCard, FormError, IN, Ico, TEXTAREA, btnClass } from './network-kit'
import { runAction } from './run-action'
import { useUnsavedChanges } from './useUnsavedChanges'
import { VerifiedControl } from './VerifiedControl'

export interface ServiceFormProps {
  /** Undefined means create. */
  service?: EVService
  /** The listing's review status; absent on create, which defaults to approved. */
  status?: string
  /** Who last verified it, for the Verified control; not on the public service. */
  verifiedBy?: string | null
  action: (form: FormData) => Promise<{ ok: boolean; message?: string }>
  /**
   * On create only: the account that will own the service and manage it under
   * Services in the partner portal (saveService `ownerId`). Without it the
   * service has no owner, as before.
   */
  owner?: { id: string; name: string; email: string }
}

export function ServiceForm({ service, status, verifiedBy, action, owner }: ServiceFormProps) {
  const router = useRouter()
  const toast = useAdminToast()
  const [isPending, startTransition] = React.useTransition()
  const [error, setError] = React.useState<string | null>(null)
  const formRef = React.useRef<HTMLFormElement>(null)
  const { markClean, markDirty, confirmLeave } = useUnsavedChanges(formRef)

  /*
    Adding a service FOR a partner (Members → Add account, or a member's page)
    is a short form: what the listing needs and where it is, with the pin from
    the device in one tap. The research fields (slug, cover photo path,
    province, raw coordinates, applicant, research profile) and the Verified
    switch stay on the full form, which an operator uses for the team's own
    entries and for every edit.
  */
  const simple = !service && Boolean(owner)
  const [lat, setLat] = React.useState<number | null>(null)
  const [lng, setLng] = React.useState<number | null>(null)
  // Controlled so "Use my current location" can move it to the pin's city.
  const [city, setCity] = React.useState(service?.address.city ?? '')
  const leaveTo = simple && owner ? `/admin/members/${owner.id}` : '/admin/services'

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    // The pin lives in state on the short form; empty means "no pin", which a service may have.
    if (simple) {
      form.set('lat', lat === null ? '' : String(lat))
      form.set('lng', lng === null ? '' : String(lng))
    }
    setError(null)

    startTransition(async () => {
      const result = await runAction(() => action(form))
      if (result.ok) {
        markClean()
        toast.success(result.message ?? 'Saved.')
        router.push('/admin/services')
        // Without this the list renders the router's cached copy, so a save
        // looks like it did nothing.
        router.refresh()
      } else {
        setError(result.message ?? 'Could not save.')
      }
    })
  }

  return (
    <form ref={formRef} onSubmit={handleSubmit} className={FORM_COL}>
      {/* First on the page: the one setting that puts a public claim on the service. */}
      {simple ? null : (
        <VerifiedControl
          kind="service"
          noun="service"
          isVerified={service?.isVerified ?? false}
          verifiedAt={service?.verifiedAt}
          verifiedBy={verifiedBy}
          saveLabel={service ? 'Save changes' : 'Create service'}
        />
      )}

      {!service && owner ? <input type="hidden" name="ownerId" value={owner.id} /> : null}

      <FormCard
        title="Business"
        sub={
          !service && owner ? (
            <>
              Owned by the account <b>{owner.email}</b>, which manages it under Services in the partner portal. The contact
              details below are the ones shown on the listing.
            </>
          ) : (
            <>Appears in the services directory and on the business&apos;s own page.</>
          )
        }
      >
        <div className={FGRID}>
          <Fld label="Name" htmlFor="name" required full>
            <input id="name" name="name" required defaultValue={service?.name} className={IN} />
          </Fld>

          <Fld label="Category" htmlFor="category" required>
            <FieldSelect
              id="category"
              name="category"
              required
              defaultValue={service?.category ?? SERVICE_CATEGORY_KEYS[0]}>
              {SERVICE_CATEGORY_KEYS.map((key) => (
                <option key={key} value={key}>
                  {SERVICE_CATEGORY_META[key].label}
                </option>
              ))}
            </FieldSelect>
          </Fld>

          {simple ? null : (
            <Fld
              label="URL slug"
              htmlFor="slug"
              hint="Leave blank to generate from the name."
            >
              <input
                id="slug"
                name="slug"
                defaultValue={service?.slug}
                className={cn(IN, 'font-mono')}
              />
            </Fld>
          )}

          {/*
            Status is chosen here rather than left to the schema default.
            The default is 'pending', which is right for the public application
            form and wrong for an operator: a service added here used to land
            in the review queue, invisible on the directory, as though a
            stranger had submitted it.
          */}
          <Fld
            label="Status"
            htmlFor="status"
            required
            hint={simple ? 'Live puts it in the directory now; not yet keeps it off until you approve it.' : 'Approved services appear in the public directory.'}
          >
            <FieldSelect
              id="status"
              name="status"
              defaultValue={status ?? 'approved'}>
              {simple ? (
                <>
                  <option value="approved">Live in the directory now</option>
                  <option value="pending">Not yet — keep it off for now</option>
                </>
              ) : (
                <>
                  <option value="approved">Approved — listed publicly</option>
                  <option value="pending">Pending — in the review queue</option>
                  <option value="rejected">Rejected — hidden</option>
                </>
              )}
            </FieldSelect>
          </Fld>

          <Fld label="Description" htmlFor="description" full>
            <textarea
              id="description"
              name="description"
              rows={3}
              defaultValue={service?.description}
              className={TEXTAREA}
            />
          </Fld>
        </div>
      </FormCard>

      <FormCard
        title="Location"
        sub={
          simple ? (
            <>Where customers find them. Standing at the business? Use your current location to drop the pin in one tap.</>
          ) : (
            <>Coordinates place the business on the directory map.</>
          )
        }
        i={1}
      >
        <div className={FGRID}>
          <Fld label="Street" htmlFor="street" full>
            <input id="street" name="street" defaultValue={service?.address.street} className={IN} />
          </Fld>

          <Fld label="Area" htmlFor="area">
            <input id="area" name="area" defaultValue={service?.address.area} className={IN} />
          </Fld>

          <Fld label="City" htmlFor="city" required>
            <FieldSelect
              id="city"
              name="city"
              required
              // Deliberately unset — see the same note in StationForm.
              value={city}
              onChange={(event) => setCity(event.target.value)}>
              <option value="" disabled>
                Select a city
              </option>
              {cityOptions(service?.address.city, { nationwide: true }).map((city) => (
                <option key={city} value={city}>
                  {city}
                </option>
              ))}
            </FieldSelect>
          </Fld>

          {simple ? (
            <div className="col-span-full" data-lenis-prevent>
              <LocationPicker
                idPrefix="admin-svc"
                lat={lat}
                lng={lng}
                onChange={(next) => {
                  markDirty()
                  setLat(next.lat)
                  setLng(next.lng)
                  setError(null)
                }}
                onCityFound={(found) => {
                  markDirty()
                  setCity(found)
                }}
              />
            </div>
          ) : (
            <>
          <Fld label="Province" htmlFor="province">
            <input id="province" name="province" defaultValue={service?.address.province} className={IN} />
          </Fld>

          <Fld label="Country" htmlFor="country">
            <input
              id="country"
              name="country"
              defaultValue={service?.address.country ?? 'Pakistan'}
              className={IN}
            />
          </Fld>

          <Fld label="Latitude" htmlFor="lat" hint="Decimal degrees inside Pakistan, e.g. 24.8607. Leave both at 0 when there is no reliable pin.">
            <input
              id="lat"
              name="lat"
              type="number"
              step="any"
              defaultValue={service?.coordinates.lat ?? 0}
              className={cn(IN, 'font-mono')}
            />
          </Fld>

          <Fld label="Longitude" htmlFor="lng" hint="Decimal degrees, e.g. 67.0011">
            <input
              id="lng"
              name="lng"
              type="number"
              step="any"
              defaultValue={service?.coordinates.lng ?? 0}
              className={cn(IN, 'font-mono')}
            />
          </Fld>
            </>
          )}
        </div>
      </FormCard>

      <FormCard title={simple ? 'Contact' : 'Contact and presentation'} i={2}>
        <div className={FGRID}>
          <Fld label="Phone" htmlFor="phone" hint="Required unless the business publishes only an email or a website.">
            <input id="phone" name="phone" defaultValue={service?.phone} className={IN} />
          </Fld>

          <Fld label="Email" htmlFor="email">
            <input id="email" name="email" type="email" defaultValue={service?.email ?? owner?.email} className={IN} />
          </Fld>

          <Fld label="Website" htmlFor="website" full>
            <input id="website" name="website" type="url" defaultValue={service?.website} className={IN} />
          </Fld>

          {simple ? null : (
            <Fld
              label="Cover photo path"
              htmlFor="coverPhoto"
              hint="Path under /public, e.g. /images/services/name.jpg"
              full
            >
              <input
                id="coverPhoto"
                name="coverPhoto"
                defaultValue={service?.coverPhoto}
                className={cn(IN, 'font-mono')}
              />
            </Fld>
          )}

          {/* No rating field. Services have no review table, so any figure
              typed here would be a score no customer gave. Verified is the
              card at the top of the form. */}
        </div>
      </FormCard>

      {/*
        What the applicant told us. Editable, because a reviewer often fixes a
        typo before approving; the contact person never appears publicly.
      */}
      {/* The short form stops at contact: WhatsApp, social page, prices and hours
          are the owner's to add in their own portal. */}
      {simple ? null : (
      <FormCard title="Applicant and details" sub={<>The contact person is for the team only. WhatsApp, social page, year, makes, prices and hours appear on the public listing once it is approved.</>} i={3}>
        <div className={FGRID}>
          <Fld label="Contact person" htmlFor="contactName">
            <input id="contactName" name="contactName" maxLength={120} defaultValue={service?.contactName} className={IN} />
          </Fld>
          <Fld label="Their role" htmlFor="contactRole" hint="Owner, manager…">
            <input id="contactRole" name="contactRole" maxLength={80} defaultValue={service?.contactRole} className={IN} />
          </Fld>
          <ServiceExtraFields service={service} />
        </div>
      </FormCard>
      )}

      {/*
        The researched profile behind EV Charger Installers & Suppliers and EV
        Roadside Assistance listings: verification level, charger types,
        power, connectors, coverage, social links and source URLs. JSON, so a
        field can be added without a schema change; the save checks it and
        keeps only the known fields. Empty for an ordinary listing.
      */}
      {simple ? null : (
      <FormCard
        title="Research profile"
        sub={<>JSON. Needs <code>verification</code> (verified, partially-verified or unverified) and a <code>sources</code> list of {'{ label, url }'}. Leave empty for a listing without one. See data/research/ev-providers.json for the full shape.</>}
        i={4}
      >
        <Fld label="Profile (JSON)" htmlFor="profile" full>
          <textarea
            id="profile"
            name="profile"
            rows={14}
            spellCheck={false}
            defaultValue={service?.profile ? JSON.stringify(service.profile, null, 2) : ''}
            className={cn(TEXTAREA, 'font-mono text-[13px]')}
          />
        </Fld>
      </FormCard>
      )}

      {error ? <FormError>{error}</FormError> : null}

      <div className={FORM_ACTS}>
        <button type="submit" disabled={isPending} className={btnClass('ink')}>
          {isPending ? <Loader2 size={18} className="animate-spin" aria-hidden="true" /> : <Ico name="check" />}
          {service ? 'Save changes' : 'Create service'}
        </button>
        <button
          type="button"
          onClick={() => {
            if (confirmLeave()) router.push(leaveTo)
          }}
          className={btnClass('line')}
        >
          Cancel
        </button>
      </div>
    </form>
  )
}

/** The optional fields a listing shows once approved (full form only; on the short form the owner adds them in their portal). */
function ServiceExtraFields({ service }: { service?: EVService }) {
  return (
    <>
      <Fld label="WhatsApp" htmlFor="whatsapp">
        <input id="whatsapp" name="whatsapp" type="tel" maxLength={20} defaultValue={service?.whatsapp} className={IN} />
      </Fld>
      <Fld label="Year established" htmlFor="yearEstablished">
        <input
          id="yearEstablished"
          name="yearEstablished"
          type="number"
          min={1947}
          max={new Date().getFullYear()}
          defaultValue={service?.yearEstablished}
          className={IN}
        />
      </Fld>
      <Fld label="Facebook or Instagram page" htmlFor="socialUrl" full>
        <input id="socialUrl" name="socialUrl" type="url" maxLength={300} defaultValue={service?.socialUrl} className={IN} />
      </Fld>
      <Fld label="EV makes they work with" htmlFor="brands" full>
        <input id="brands" name="brands" maxLength={300} defaultValue={service?.brands} className={IN} />
      </Fld>
      <Fld label="Prices" htmlFor="pricing" full>
        <textarea id="pricing" name="pricing" rows={3} maxLength={600} defaultValue={service?.pricing} className={TEXTAREA} />
      </Fld>
      <div className="col-span-full grid gap-2">
        <p className="m-0 text-sm font-medium text-ink">Opening hours</p>
        <HoursFields initial={service?.operatingHours} />
      </div>
    </>
  )
}
