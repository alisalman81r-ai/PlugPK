// src/components/business/team/TeamManager.tsx
'use client'

import { Loader2 } from '@/components/ui/icons'
import { useRouter } from 'next/navigation'
import * as React from 'react'

import { AdmIcon } from '@/components/admin/admin-icons'
import { Fld, FormError, IN } from '@/components/admin/network-kit'
import { inviteOperator, removeOperator, renewInvite, updateOperator, type TeamResult } from '@/lib/db/team-actions'
import type { ActivityView, TeamMemberView } from '@/lib/db/team-queries'
import {
  describePermissions,
  OWNER_ONLY_INFO,
  PERMISSION_INFO,
  presetFor,
  ROLE_PRESETS,
  TEAM_PERMISSIONS,
  VISIBLE_PERMISSIONS,
  type TeamPermission,
} from '@/lib/team-permissions'
import { cn, formatRelativeTime } from '@/lib/utils'

import { BizKpi } from '../BizKpi'
import { FormOk } from '../host/biz-kit'

/**
 * The owner's Team page: invite an operator, choose which stations they work
 * on and what they may do there, change or remove them later, and read what
 * everyone has changed.
 *
 * Every button here calls a server action that checks, on the server, that
 * the signed-in account owns these stations (team-actions.ts). This component
 * decides nothing about access; it only draws the choices.
 */

interface Props {
  members: TeamMemberView[]
  listings: { id: string; name: string; city: string }[]
  activity: ActivityView[]
}

const PRESET_LABEL = { admin: 'Operator admin', staff: 'Station staff', custom: 'Custom access' } as const

export function TeamManager({ members, listings, activity }: Props) {
  const [editing, setEditing] = React.useState<'new' | string | null>(members.length === 0 ? 'new' : null)
  const [issued, setIssued] = React.useState<{ name: string; link: string; emailed: boolean } | null>(null)
  const active = members.filter((m) => m.status === 'active')
  const invited = members.filter((m) => m.status === 'invited')

  return (
    <>
      <div className="biz-kpis">
        <BizKpi icon="users" label="Operators" value={active.length} note={active.length ? 'Working on your stations' : 'Nobody yet'} lit={active.length > 0} />
        <BizKpi icon="send" label="Invites waiting" value={invited.length} note={invited.length ? 'Not accepted yet' : 'None outstanding'} />
        <BizKpi icon="building" label="Your stations" value={listings.length} note="You can give access to each" />
        <BizKpi icon="shield" label="Always yours" value={4} note="Payouts, documents, team, new stations" />
      </div>

      {issued ? (
        <InviteIssued
          name={issued.name}
          link={issued.link}
          emailed={issued.emailed}
          onClose={() => setIssued(null)}
        />
      ) : null}

      <section aria-labelledby="team-list" className="card">
        <div className="chead">
          <div className="min-w-0">
            <h2 id="team-list">Your team</h2>
            <p>Operators sign in with their own account and see only the stations and sections you give them.</p>
          </div>
          {editing !== 'new' ? (
            <button type="button" className="btn btn--volt btn--sm" onClick={() => setEditing('new')}>
              <AdmIcon name="userplus" />
              Invite an operator
            </button>
          ) : null}
        </div>

        {editing === 'new' ? (
          <div className="cbody border-b border-ink/[.07]">
            <OperatorForm
              listings={listings}
              onCancel={members.length > 0 ? () => setEditing(null) : undefined}
              onDone={(result, name) => {
                setEditing(null)
                if (result.link) setIssued({ name, link: result.link, emailed: result.emailed === true })
              }}
            />
          </div>
        ) : null}

        {members.length === 0 && editing !== 'new' ? (
          <div className="cbody">
            <p className="biz-muted m-0">No operators yet. Invite someone to help run your stations.</p>
          </div>
        ) : (
          <ul className="m-0 list-none p-0">
            {members.map((member) => (
              <li key={member.id} className="border-b border-ink/[.07] last:border-b-0">
                {editing === member.id ? (
                  <div className="cbody">
                    <OperatorForm
                      listings={listings}
                      member={member}
                      onCancel={() => setEditing(null)}
                      onDone={() => setEditing(null)}
                    />
                  </div>
                ) : (
                  <MemberRow
                    member={member}
                    listings={listings}
                    onEdit={() => setEditing(member.id)}
                    onIssued={(link, emailed) => setIssued({ name: member.name, link, emailed })}
                  />
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <ActivityFeed activity={activity} manyStations={listings.length > 1} />
    </>
  )
}

/** The link just issued, with a copy button: email may not be configured, or may land in spam. */
function InviteIssued({ name, link, emailed, onClose }: { name: string; link: string; emailed: boolean; onClose: () => void }) {
  const [copied, setCopied] = React.useState(false)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      // Selecting the field is the fallback; the link is on screen.
    }
  }
  return (
    <div role="status" className="note note--act">
      <AdmIcon name="send" />
      <span className="biz-grow min-w-0">
        <b>{emailed ? `Invite emailed to ${name}` : `Invite ready for ${name}`}</b>
        {emailed
          ? 'They can also use this link. It works for 7 days and only for the email you entered.'
          : 'Email could not be sent from here, so share this link with them yourself. It works for 7 days and only for the email you entered.'}
        <span className="mt-2.5 flex flex-wrap items-center gap-2">
          <input
            readOnly
            value={link}
            onFocus={(e) => e.currentTarget.select()}
            aria-label="Invite link"
            className={cn(IN, 'h-10 min-w-0 flex-1 font-mono text-[12.5px]')}
          />
          <button type="button" className="btn btn--ink btn--sm" onClick={copy}>
            <AdmIcon name={copied ? 'check' : 'ext'} />
            {copied ? 'Copied' : 'Copy link'}
          </button>
          <button type="button" className="btn btn--line btn--sm" onClick={onClose}>
            Done
          </button>
        </span>
      </span>
    </div>
  )
}

function stationWords(member: TeamMemberView, listings: Props['listings']): string {
  if (member.allListings) return 'All your stations, including new ones'
  const names = listings.filter((l) => member.listingIds.includes(l.id)).map((l) => l.name)
  if (names.length === 0) return 'No stations'
  return names.join(', ')
}

function MemberRow({
  member,
  listings,
  onEdit,
  onIssued,
}: {
  member: TeamMemberView
  listings: Props['listings']
  onEdit: () => void
  onIssued: (link: string, emailed: boolean) => void
}) {
  const router = useRouter()
  const [busy, setBusy] = React.useState<'remove' | 'renew' | null>(null)
  const [confirm, setConfirm] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  const preset = presetFor(member.permissions)

  const run = async (kind: 'remove' | 'renew') => {
    setBusy(kind)
    setError(null)
    try {
      const result = kind === 'remove' ? await removeOperator(member.id) : await renewInvite(member.id)
      if (!result.ok) {
        setError(result.message ?? 'Could not do that.')
        return
      }
      if (kind === 'renew' && result.link) onIssued(result.link, result.emailed === true)
      setConfirm(false)
      router.refresh()
    } catch {
      setError('Could not reach plugpk. Check your connection and try again.')
    } finally {
      setBusy(null)
    }
  }

  const status =
    member.status === 'active'
      ? { label: 'Active', tone: 'pill--ok', dot: 'dot--ok' }
      : member.expired
        ? { label: 'Invite expired', tone: 'pill--bad', dot: 'dot--bad' }
        : { label: 'Invited', tone: 'pill--warn', dot: 'dot--warn' }

  return (
    <div className="grid gap-3 px-[22px] py-[18px] sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start">
      <div className="flex min-w-0 gap-3.5">
        <span
          aria-hidden="true"
          className="grid h-11 w-11 flex-none place-items-center rounded-full bg-ink font-display text-lg text-volt"
        >
          {member.name.slice(0, 1).toUpperCase()}
        </span>
        <div className="min-w-0">
          <p className="m-0 flex flex-wrap items-center gap-2">
            <b className="text-[16px] font-semibold text-ink">{member.name}</b>
            <span className={cn('pill', status.tone)}>
              <i className={cn('dot', status.dot)} aria-hidden="true" />
              {status.label}
            </span>
            <span className="pill pill--unk">{PRESET_LABEL[preset]}</span>
          </p>
          <p className="m-0 mt-1 truncate text-[13.5px] text-muted">{member.email}</p>
          <dl className="m-0 mt-2.5 grid gap-1 text-[13.5px]">
            <div className="flex gap-2">
              <dt className="w-[92px] flex-none text-muted">Can manage</dt>
              <dd className="m-0 text-ink">{describePermissions(member.permissions)}</dd>
            </div>
            <div className="flex gap-2">
              <dt className="w-[92px] flex-none text-muted">Stations</dt>
              <dd className="m-0 text-ink">{stationWords(member, listings)}</dd>
            </div>
            <div className="flex gap-2">
              <dt className="w-[92px] flex-none text-muted">{member.status === 'active' ? 'Joined' : 'Invited'}</dt>
              <dd className="m-0 text-muted">
                {formatRelativeTime((member.status === 'active' ? member.acceptedAt : member.invitedAt) ?? new Date().toISOString())}
              </dd>
            </div>
          </dl>
          {error ? (
            <div className="mt-3">
              <FormError>{error}</FormError>
            </div>
          ) : null}
        </div>
      </div>

      <div className="flex flex-wrap gap-2 sm:justify-end">
        {confirm ? (
          <>
            <span className="self-center text-[13px] text-muted">
              {member.status === 'active' ? 'Remove their access now?' : 'Cancel this invite?'}
            </span>
            <button type="button" className="btn btn--sm bg-[#b23b0d] text-white" onClick={() => run('remove')} disabled={busy !== null}>
              {busy === 'remove' ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <AdmIcon name="check" />}
              {member.status === 'active' ? 'Remove' : 'Cancel invite'}
            </button>
            <button type="button" className="btn btn--line btn--sm" onClick={() => setConfirm(false)} disabled={busy !== null}>
              Keep
            </button>
          </>
        ) : (
          <>
            <button type="button" className="btn btn--line btn--sm" onClick={onEdit}>
              <AdmIcon name="pen" />
              Edit access
            </button>
            {member.status === 'invited' ? (
              <button type="button" className="btn btn--line btn--sm" onClick={() => run('renew')} disabled={busy !== null}>
                {busy === 'renew' ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <AdmIcon name="refresh" />}
                Send again
              </button>
            ) : null}
            <button
              type="button"
              className="btn btn--line btn--sm"
              onClick={() => setConfirm(true)}
              aria-label={member.status === 'active' ? `Remove ${member.name}` : `Cancel ${member.name}'s invite`}
            >
              <AdmIcon name="trash" />
              {member.status === 'active' ? 'Remove' : 'Cancel'}
            </button>
          </>
        )}
      </div>
    </div>
  )
}

/** Invite a new operator, or change an existing one's access. */
function OperatorForm({
  listings,
  member,
  onCancel,
  onDone,
}: {
  listings: Props['listings']
  member?: TeamMemberView
  onCancel?: () => void
  onDone: (result: TeamResult, name: string) => void
}) {
  const router = useRouter()
  const id = member?.id ?? 'new'
  const [name, setName] = React.useState(member?.name ?? '')
  const [email, setEmail] = React.useState(member?.email ?? '')
  const [permissions, setPermissions] = React.useState<TeamPermission[]>(
    member?.permissions ?? ROLE_PRESETS.find((p) => p.key === 'staff')!.permissions,
  )
  // One station: there is nothing to choose, so it is simply that station.
  const [allListings, setAllListings] = React.useState(member?.allListings ?? listings.length > 1)
  const [listingIds, setListingIds] = React.useState<string[]>(
    member?.listingIds ?? (listings.length === 1 ? [listings[0]!.id] : []),
  )
  const [busy, setBusy] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  const [saved, setSaved] = React.useState(false)
  const preset = presetFor(permissions)

  const toggle = (permission: TeamPermission) =>
    setPermissions((current) =>
      TEAM_PERMISSIONS.filter((p) => (p === permission ? !current.includes(p) : current.includes(p))),
    )

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const input = { name, email, permissions, allListings, listingIds }
      const result = member ? await updateOperator(member.id, input) : await inviteOperator(input)
      if (!result.ok) {
        setError(result.message ?? 'Could not save.')
        return
      }
      setSaved(true)
      router.refresh()
      onDone(result, name.trim())
    } catch {
      setError('Could not reach plugpk. Check your connection and try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-[22px]" aria-label={member ? `Access for ${member.name}` : 'Invite an operator'}>
      <div>
        <h3 className="m-0 font-display text-[22px] font-normal text-ink">
          {member ? `Access for ${member.name}` : 'Invite an operator'}
        </h3>
        <p className="m-0 mt-1 text-[14px] text-muted">
          {member
            ? 'Changes apply the next time they open a page.'
            : 'They get an email with a link. They accept by signing in with this email address.'}
        </p>
      </div>

      <div className="grid gap-[18px] sm:grid-cols-2">
        <Fld label="Their name" htmlFor={`op-name-${id}`}>
          <input
            id={`op-name-${id}`}
            className={IN}
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={80}
            autoComplete="off"
            required
            placeholder="Ali Raza"
          />
        </Fld>
        <Fld label="Their email" htmlFor={`op-email-${id}`} hint={member ? 'The invite is tied to this address.' : undefined}>
          <input
            id={`op-email-${id}`}
            className={IN}
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            disabled={Boolean(member)}
            autoComplete="off"
            required
            placeholder="ali@example.com"
          />
        </Fld>
      </div>

      <fieldset className="m-0 min-w-0 border-0 p-0">
        <legend className="mb-2.5 text-[14px] font-semibold text-ink">Role</legend>
        <div className="grid gap-2.5 sm:grid-cols-3">
          {ROLE_PRESETS.map((role) => (
            <button
              key={role.key}
              type="button"
              aria-pressed={preset === role.key}
              onClick={() => setPermissions([...role.permissions])}
              className={cn(
                'rounded-2xl border-[1.5px] px-4 py-3 text-left transition-[border-color,background-color] duration-200',
                preset === role.key ? 'border-ink bg-ink text-white' : 'border-ink/[.09] bg-white hover:border-ink/30',
              )}
            >
              <b className="block text-[14.5px] font-semibold">{role.label}</b>
              <span className={cn('mt-0.5 block text-[12.5px] leading-snug', preset === role.key ? 'text-white/70' : 'text-muted')}>
                {role.hint}
              </span>
            </button>
          ))}
          <div
            aria-hidden={preset !== 'custom'}
            className={cn(
              'rounded-2xl border-[1.5px] px-4 py-3',
              preset === 'custom' ? 'border-ink bg-ink text-white' : 'border-dashed border-ink/[.12] text-muted',
            )}
          >
            <b className="block text-[14.5px] font-semibold">Custom</b>
            <span className={cn('mt-0.5 block text-[12.5px] leading-snug', preset === 'custom' ? 'text-white/70' : '')}>
              Tick exactly what they can do below.
            </span>
          </div>
        </div>
      </fieldset>

      <fieldset className="m-0 min-w-0 border-0 p-0">
        <legend className="mb-2.5 text-[14px] font-semibold text-ink">What they can manage</legend>
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {VISIBLE_PERMISSIONS.map((permission) => {
            const on = permissions.includes(permission)
            return (
              <label
                key={permission}
                className={cn(
                  'flex cursor-pointer gap-3 rounded-2xl border-[1.5px] px-3.5 py-3 transition-[border-color,background-color] duration-200',
                  on ? 'border-ink bg-[#F7FFE0]' : 'border-ink/[.09] bg-white hover:border-ink/30',
                )}
              >
                <input
                  type="checkbox"
                  checked={on}
                  onChange={() => toggle(permission)}
                  className="mt-0.5 h-[18px] w-[18px] flex-none accent-[#0B0C0E]"
                />
                <span className="min-w-0">
                  <b className="block text-[14px] font-semibold text-ink">{PERMISSION_INFO[permission].label}</b>
                  <span className="block text-[12.5px] leading-snug text-muted">{PERMISSION_INFO[permission].hint}</span>
                </span>
              </label>
            )
          })}
        </div>
        <p className="m-0 mt-3 flex items-start gap-2 text-[13px] leading-snug text-muted [&_svg]:mt-px [&_svg]:h-4 [&_svg]:w-4 [&_svg]:flex-none">
          <AdmIcon name="shield" />
          <span>
            Always yours alone: {Object.values(OWNER_ONLY_INFO).join(', ').toLowerCase()}. Operators can never change these.
          </span>
        </p>
      </fieldset>

      {listings.length > 1 ? (
        <fieldset className="m-0 min-w-0 border-0 p-0">
          <legend className="mb-2.5 text-[14px] font-semibold text-ink">Which stations</legend>
          <label
            className={cn(
              'mb-2 flex cursor-pointer items-center gap-3 rounded-2xl border-[1.5px] px-3.5 py-3',
              allListings ? 'border-ink bg-[#F7FFE0]' : 'border-ink/[.09] bg-white',
            )}
          >
            <input
              type="checkbox"
              checked={allListings}
              onChange={(e) => setAllListings(e.target.checked)}
              className="h-[18px] w-[18px] flex-none accent-[#0B0C0E]"
            />
            <span>
              <b className="block text-[14px] font-semibold text-ink">All my stations</b>
              <span className="block text-[12.5px] text-muted">Including any you add later.</span>
            </span>
          </label>
          {!allListings ? (
            <div className="grid gap-2 sm:grid-cols-2">
              {listings.map((listing) => {
                const on = listingIds.includes(listing.id)
                return (
                  <label
                    key={listing.id}
                    className={cn(
                      'flex cursor-pointer items-center gap-3 rounded-2xl border-[1.5px] px-3.5 py-3',
                      on ? 'border-ink bg-[#F7FFE0]' : 'border-ink/[.09] bg-white hover:border-ink/30',
                    )}
                  >
                    <input
                      type="checkbox"
                      checked={on}
                      onChange={() =>
                        setListingIds((current) => (on ? current.filter((x) => x !== listing.id) : [...current, listing.id]))
                      }
                      className="h-[18px] w-[18px] flex-none accent-[#0B0C0E]"
                    />
                    <span className="min-w-0">
                      <b className="block truncate text-[14px] font-semibold text-ink">{listing.name}</b>
                      <span className="block text-[12.5px] text-muted">{listing.city}</span>
                    </span>
                  </label>
                )
              })}
            </div>
          ) : null}
        </fieldset>
      ) : null}

      {error ? <FormError>{error}</FormError> : null}
      {saved && member ? <FormOk>Saved.</FormOk> : null}

      <div className="flex flex-wrap gap-2.5">
        <button type="submit" className="btn btn--ink" disabled={busy}>
          {busy ? <Loader2 size={18} className="animate-spin" aria-hidden="true" /> : <AdmIcon name={member ? 'check' : 'send'} />}
          {member ? 'Save access' : 'Send invite'}
        </button>
        {onCancel ? (
          <button type="button" className="btn btn--line" onClick={onCancel} disabled={busy}>
            Cancel
          </button>
        ) : null}
      </div>
    </form>
  )
}

/** What everyone has changed, newest first. */
function ActivityFeed({ activity, manyStations }: { activity: ActivityView[]; manyStations: boolean }) {
  return (
    <section aria-labelledby="team-activity" className="card">
      <div className="chead">
        <div className="min-w-0">
          <h2 id="team-activity">Activity</h2>
          <p>Every change made in the portal, by you or your operators.</p>
        </div>
      </div>
      {activity.length === 0 ? (
        <div className="cbody">
          <p className="biz-muted m-0">Nothing yet. Changes to your stations will appear here.</p>
        </div>
      ) : (
        <ol className="m-0 list-none p-0">
          {activity.map((row) => (
            <li key={row.id} className="flex gap-3.5 border-b border-ink/[.07] px-[22px] py-3.5 last:border-b-0">
              <span
                aria-hidden="true"
                className={cn(
                  'mt-0.5 grid h-8 w-8 flex-none place-items-center rounded-full text-[13px] font-semibold',
                  row.actorRole === 'operator' ? 'bg-[#F7FFE0] text-ink ring-1 ring-ink/10' : 'bg-ink text-volt',
                )}
              >
                {row.actorName.slice(0, 1).toUpperCase()}
              </span>
              <div className="min-w-0">
                <p className="m-0 text-[14px] leading-snug text-ink">
                  <b className="font-semibold">{row.actorName}</b>
                  <span className="text-muted"> · {row.actorRole === 'operator' ? 'Operator' : 'Owner'}</span>
                </p>
                <p className="m-0 mt-0.5 text-[14px] leading-snug text-ink">{row.summary}</p>
                <p className="m-0 mt-1 text-[12.5px] text-muted">
                  {manyStations ? `${row.listingName} · ` : ''}
                  <time dateTime={row.at}>{formatRelativeTime(row.at)}</time>
                </p>
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}
