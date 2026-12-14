// src/app/(auth)/signup/page.tsx
import type { Metadata } from 'next'

import { AuthHeader } from '@/components/auth/AuthHeader'
import { ProviderButtons } from '@/components/auth/ProviderButtons'
import { SignUpForm } from '@/components/auth/SignUpForm'
import { enabledProviders } from '@/lib/oauth/providers'
import { safeRedirect } from '@/lib/safe-redirect'
import { isWhatsAppConfigured } from '@/lib/whatsapp'

export const metadata: Metadata = {
  title: 'Create Account',
  description: "Join plugpk — Pakistan's EV community.",
}

interface PageProps {
  searchParams: { redirect?: string; auth_error?: string; auth_provider?: string }
}

/*
  Ways in: email and password, plus Google and Apple when each is configured
  on this deployment (enabledProviders). A button only appears when its way in works — one
  that did nothing would be a dead end that looks like the fast path.
*/
export default function SignUpPage({ searchParams }: PageProps) {
  // Carried through so somebody who came here to list a business is taken
  // back to the form once the account exists, rather than to the dashboard.
  const redirectTo = searchParams.redirect ? safeRedirect(searchParams.redirect) : undefined

  return (
    <>
      {redirectTo?.startsWith('/business') ? (
        <AuthHeader
          eyebrow="Become a partner"
          title="Create your partner account."
          subtitle="Next you will add your charger or EV service. Every listing is reviewed before it goes live."
        />
      ) : (
        <AuthHeader eyebrow="Get started" title="Create your account." subtitle="Join the EV owners on plugpk" />
      )}
      <ProviderButtons
        providers={enabledProviders()}
        redirectTo={redirectTo ?? '/dashboard'}
        error={{ code: searchParams.auth_error ?? null, provider: searchParams.auth_provider ?? null }}
      >
        <SignUpForm redirectTo={redirectTo} phoneEnabled={isWhatsAppConfigured()} />
      </ProviderButtons>
    </>
  )
}
