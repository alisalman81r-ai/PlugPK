// src/app/admin/(protected)/settings/page.tsx
import { redirect } from 'next/navigation'

import { AdminHeader } from '@/components/admin/AdminHeader'
import { AccountSettings } from '@/components/dashboard/AccountSettings'
import { SignInMethods } from '@/components/dashboard/SignInMethods'
import { getCurrentProfile } from '@/lib/db/session-actions'
import { getMySignInMethods } from '@/lib/db/sign-in-methods-actions'
import { isProviderId, PROVIDER_LABEL } from '@/lib/oauth/providers-public'
import { authErrorMessage } from '@/lib/oauth/redirects'
import { requireAdminPage } from '@/lib/db/admin-access'

/**
 * The signed-in operator's own account, inside the admin portal: name, photo,
 * city, password and signed-in devices. The same form and the same actions as
 * the member dashboard's settings page — an operator is an account like any
 * other — without the driver's garage row, which has no place here.
 *
 * The (protected) layout has already checked this is an operator; this page
 * only reads whose account it is.
 */

export const dynamic = 'force-dynamic'

export const metadata = { title: 'Account settings' }

export default async function AdminSettingsPage({
  searchParams,
}: {
  searchParams: { changePassword?: string; connected?: string; auth_error?: string; auth_provider?: string }
}) {
  await requireAdminPage()
  const profile = await getCurrentProfile()
  if (!profile) redirect('/login?redirect=/admin/settings')
  const methods = await getMySignInMethods()
  const connected = searchParams.connected
  const errorText = authErrorMessage(searchParams.auth_error, searchParams.auth_provider)
  const flash =
    connected && isProviderId(connected)
      ? { tone: 'ok' as const, text: `${PROVIDER_LABEL[connected]} is connected. You can sign in with it now.` }
      : errorText
        ? { tone: 'bad' as const, text: errorText }
        : undefined

  return (
    <>
      <AdminHeader title="Account settings" description="Your profile, password and signed-in devices." />
      <div className="max-w-3xl" data-in>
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
          mustChangePassword={profile.mustChangePassword || searchParams.changePassword === '1'}
          showVehicle={false}
          signInMethods={methods ? <SignInMethods methods={methods} returnTo="/admin/settings" flash={flash} /> : null}
        />
      </div>
    </>
  )
}
