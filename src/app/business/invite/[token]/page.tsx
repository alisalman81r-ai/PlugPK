// src/app/business/invite/[token]/page.tsx
import { ArrowRight } from '@/components/ui/icons'
import type { Metadata } from 'next'
import Link from 'next/link'

import { SHELL_BAR_LINK, SHELL_LEAD, SHELL_TITLE, ShellChip, StandaloneShell } from '@/components/auth/StandaloneShell'
import { AcceptInvite } from '@/components/business/team/AcceptInvite'
import { BtnArrow, Hl, btnClass } from '@/components/v2/ui'
import { getCurrentUser } from '@/lib/db/session-actions'
import { getInvite } from '@/lib/db/team-queries'
import { describePermissions, OWNER_ONLY_INFO } from '@/lib/team-permissions'

/**
 * Where an operator's invite link lands.
 *
 * It says who invited them, to which stations and to do what, before they
 * accept. Accepting needs an account with the invited email: signed out, they
 * are offered sign-in and sign-up and brought back here; signed in as someone
 * else, they are told which account to use. The check itself is in
 * acceptInvite, on the server — this page only explains.
 */

export const dynamic = 'force-dynamic'

export const metadata: Metadata = { title: 'Operator invite', robots: { index: false, follow: false } }

const CARD = 'mx-auto mt-10 w-full max-w-[520px] rounded-[28px] border border-ink/10 bg-white p-7 text-left shadow-e1'

export default async function InvitePage({ params }: { params: { token: string } }) {
  const [invite, user] = await Promise.all([getInvite(params.token), getCurrentUser()])
  const here = `/business/invite/${encodeURIComponent(params.token)}`

  const aside = (
    <Link href={user ? '/dashboard' : '/'} className={SHELL_BAR_LINK}>
      {user ? 'Your account' : 'plugpk home'}
      <ArrowRight size={16} aria-hidden="true" />
    </Link>
  )

  if (invite.state !== 'open') {
    return (
      <StandaloneShell aside={aside}>
        <div className="text-center">
          <ShellChip>Operator invite</ShellChip>
          <h1 className={SHELL_TITLE}>
            {invite.state === 'expired' ? (
              <>
                This invite has <Hl>expired.</Hl>
              </>
            ) : (
              <>
                This invite is <Hl>no longer open.</Hl>
              </>
            )}
          </h1>
          <p className={SHELL_LEAD}>
            {invite.state === 'expired'
              ? `Invites work for 7 days. Ask ${invite.ownerName} to send it again from their Team page.`
              : 'It may already have been accepted, or the owner cancelled it. If you were expecting access, ask the station owner to send a new invite.'}
          </p>
          <Link href="/business" className={`${btnClass('ink', 'lg')} mt-8`}>
            Go to the business portal
            <BtnArrow />
          </Link>
        </div>
      </StandaloneShell>
    )
  }

  const stations = invite.allListings
    ? 'all of their stations'
    : invite.listingNames.length === 1
      ? invite.listingNames[0]
      : `${invite.listingNames.length} stations: ${invite.listingNames.join(', ')}`
  const wrongAccount = user && user.email.toLowerCase() !== invite.email.toLowerCase()

  return (
    <StandaloneShell aside={aside}>
      <div className="text-center">
        <ShellChip>Operator invite</ShellChip>
        <h1 className={SHELL_TITLE}>
          {invite.ownerName} invited you to <Hl>operate.</Hl>
        </h1>
        <p className={SHELL_LEAD}>
          Help run {stations} on plugpk. You use your own account, and see only what {invite.ownerName} has given you.
        </p>
      </div>

      <div className={CARD}>
        <dl className="m-0 grid gap-4 text-[15px]">
          <div>
            <dt className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">Invited</dt>
            <dd className="m-0 mt-1 text-ink">
              {invite.name} · <span className="font-mono text-[14px]">{invite.email}</span>
            </dd>
          </div>
          <div>
            <dt className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">You can manage</dt>
            <dd className="m-0 mt-1 text-ink">{describePermissions(invite.permissions)}</dd>
          </div>
          <div>
            <dt className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">Stays with the owner</dt>
            <dd className="m-0 mt-1 text-muted">{Object.values(OWNER_ONLY_INFO).join(', ')}</dd>
          </div>
        </dl>

        <div className="mt-7 border-t border-ink/[.08] pt-6 text-center">
          {!user ? (
            <>
              <p className="m-0 mb-4 text-[14px] text-muted">
                Sign in or create an account with <b className="text-ink">{invite.email}</b> to accept.
              </p>
              <div className="flex flex-wrap justify-center gap-2.5">
                <Link href={`/login?redirect=${encodeURIComponent(here)}`} className={btnClass('ink', 'md')}>
                  Sign in
                  <BtnArrow />
                </Link>
                <Link href={`/signup?redirect=${encodeURIComponent(here)}`} className={btnClass('light', 'md')}>
                  Create an account
                </Link>
              </div>
            </>
          ) : wrongAccount ? (
            <p role="note" className="m-0 rounded-2xl border border-[rgba(255,176,32,.35)] bg-[rgba(255,176,32,.12)] px-4 py-3 text-[14px] text-[#6b4b00]">
              You are signed in as <b>{user.email}</b>. This invite is for <b>{invite.email}</b> — sign out and sign in
              with that account to accept it.
            </p>
          ) : (
            <AcceptInvite token={params.token} />
          )}
        </div>
      </div>
    </StandaloneShell>
  )
}
