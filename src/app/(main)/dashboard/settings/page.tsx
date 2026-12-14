// src/app/(main)/dashboard/settings/page.tsx
import type { Metadata } from 'next'
import { redirect } from 'next/navigation'

import { DashboardLayout } from '@/components/dashboard/DashboardLayout'
import { AccountSettings } from '@/components/dashboard/AccountSettings'
import { getDashboardShell } from '@/lib/db/queries'
import { SignInMethods } from '@/components/dashboard/SignInMethods'
import { getCurrentProfile } from '@/lib/db/session-actions'
import { getMySignInMethods } from '@/lib/db/sign-in-methods-actions'
import { isProviderId, PROVIDER_LABEL } from '@/lib/oauth/providers-public'
import { authErrorMessage } from '@/lib/oauth/redirects'

/**
 * Gated on the server. This page used to render for anyone who opened it,
 * showing MOCK_USER — a fixture person's name, saved stations and reviews —
 * which is why a real account never saw its own data here.
 */

export const dynamic = 'force-dynamic'

export const metadata: Metadata = { title: 'Account Settings' }

/** The note after coming back from connecting Google or Apple. */
function linkFlash(searchParams: { connected?: string; auth_error?: string; auth_provider?: string }) {
  if (searchParams.connected && isProviderId(searchParams.connected)) {
    return { tone: 'ok' as const, text: `${PROVIDER_LABEL[searchParams.connected]} is connected. You can sign in with it now.` }
  }
  const message = authErrorMessage(searchParams.auth_error, searchParams.auth_provider)
  return message ? { tone: 'bad' as const, text: message } : undefined
}

export default async function Page({
  searchParams,
}: {
  searchParams: { changePassword?: string; connected?: string; auth_error?: string; auth_provider?: string }
}) {
  const profile = await getCurrentProfile()
  if (!profile) redirect('/login?redirect=/dashboard/settings')

  const [shell, methods] = await Promise.all([getDashboardShell(profile), getMySignInMethods()])

  return (
    <DashboardLayout
      title="Account settings."
      subtitle="Your details and password"
      user={shell.user}
      stats={shell.stats}
    >
      <AccountSettings
        user={{
          name: profile.name,
          email: profile.email,
          phone: profile.phone,
          pendingPhone: profile.pendingPhone,
          phoneEnabled: profile.phoneEnabled,
          hasPassword: profile.hasPassword,
          city: profile.city,
          vehicle: profile.vehicle,
          avatar: profile.avatar,
        }}
        // The row is the authority; the query flag only covers the moment
        // between sign-in and this read.
        mustChangePassword={profile.mustChangePassword || searchParams.changePassword === '1'}
        allowDelete
        showBlocked
        signInMethods={
          methods ? <SignInMethods methods={methods} returnTo="/dashboard/settings" flash={linkFlash(searchParams)} /> : null
        }
      />
    </DashboardLayout>
  )
}
