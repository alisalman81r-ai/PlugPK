// src/app/(auth)/login/page.tsx
import type { Metadata } from 'next'
import Link from 'next/link'

import { AuthHeader } from '@/components/auth/AuthHeader'
import { LoginForm } from '@/components/auth/LoginForm'
import { ProviderButtons } from '@/components/auth/ProviderButtons'
import { ArrowLeft, Building2 } from '@/components/ui/icons'
import { ABACK } from '@/components/auth/form-ui'
import { btnClass } from '@/components/v2/ui'
import { enabledProviders } from '@/lib/oauth/providers'
import { safeRedirect } from '@/lib/safe-redirect'

export const metadata: Metadata = {
  title: 'Sign In',
  description: 'Sign in to your plugpk account.',
}

interface PageProps {
  searchParams: { redirect?: string; mode?: string; auth_error?: string; auth_provider?: string }
}

/**
 * Gated pages send people here with ?redirect= so they land back where they
 * were going. Without reading it, every sign-in went to /dashboard and someone
 * heading for the business form had to find their way back by hand.
 */
/*
  Ways in: email and password, plus Google and Apple when each is configured
  on this deployment (enabledProviders). A button only appears when its way in works — one
  that did nothing would be a dead end that looks like the fast path.
*/
/*
  ── Two doors, one account ──────────────────────────────────────────

  Drivers sign in here as they always have. Partners — anyone who lists a
  charger or an EV service — reach business sign-in through "Become a partner"
  at the foot of the card (or any business page, which sends ?redirect=
  /business/...). It is the same account and the same password; business mode
  only changes where sign-in lands: /business, which asks an account with no
  listing yet whether to list a charger or a service, and opens the portal for
  one that has a listing.
*/
export default function LoginPage({ searchParams }: PageProps) {
  // '' when no (or no safe) redirect was asked for, so each mode picks its own landing.
  const asked = safeRedirect(searchParams.redirect, '')
  const isBusiness = searchParams.mode === 'business' || asked.startsWith('/business')
  // Business mode lands on /business: a new partner is asked there whether to
  // list a charger or a service, and an existing one goes straight on to their
  // portal. Creating an account from here carries the same landing.
  const redirectTo = asked || (isBusiness ? '/business' : '/dashboard')
  const otherWays = {
    providers: enabledProviders(),
    redirectTo,
    error: { code: searchParams.auth_error ?? null, provider: searchParams.auth_provider ?? null },
  }

  if (isBusiness) {
    return (
      <>
        <AuthHeader
          eyebrow="Business account"
          title="Sign in to your business."
          subtitle="For partners who list a charger or an EV service on plugpk."
        />
        {/* No separate "New partner?" box: signing in or creating an account
            here lands on /business, which asks a new partner what to list. */}
        <ProviderButtons {...otherWays}>
          <LoginForm redirectTo={redirectTo} />
        </ProviderButtons>

        <Link href="/login" className={`${ABACK} mt-[26px]`}>
          <ArrowLeft size={16} aria-hidden="true" />
          Driver sign in
        </Link>
      </>
    )
  }

  return (
    <>
      <AuthHeader eyebrow="Sign in" title="Welcome back." subtitle="Sign in to your plugpk account" />
      <ProviderButtons {...otherWays}>
        <LoginForm redirectTo={redirectTo} />
      </ProviderButtons>

      <div className="mt-[26px] flex flex-wrap items-center justify-between gap-3.5 rounded-[18px] border border-ink/10 bg-chalk py-3.5 pl-5 pr-3.5 max-[520px]:p-3.5">
        <span className="text-sm text-muted">Own a charger or an EV service?</span>
        <Link
          href="/login?mode=business"
          className={btnClass('light', 'sm', 'border border-ink/10 max-[520px]:w-full')}
        >
          <Building2 aria-hidden="true" />
          Become a partner
        </Link>
      </div>
    </>
  )
}
