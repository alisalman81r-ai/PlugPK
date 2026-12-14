// src/app/(auth)/verify-phone/page.tsx
import type { Metadata } from 'next'
import { redirect } from 'next/navigation'

import { AuthHeader } from '@/components/auth/AuthHeader'
import { VerifyPhoneForm } from '@/components/auth/VerifyPhoneForm'
import { getCurrentProfile } from '@/lib/db/session-actions'
import { formatPhone } from '@/lib/phone'
import { safeRedirect } from '@/lib/safe-redirect'
import { isWhatsAppConfigured } from '@/lib/whatsapp'

export const metadata: Metadata = {
  title: 'Confirm your phone number',
}

export const dynamic = 'force-dynamic'

interface PageProps {
  searchParams: { next?: string }
}

/*
  Confirm the signed-in account's pending phone number with a code sent on
  WhatsApp (src/lib/db/phone-verification.ts). Reached right after the email
  code at sign-up, and after a number is added or changed in Settings. With
  nothing to confirm, or WhatsApp not set up, it simply moves on.
*/
export default async function VerifyPhonePage({ searchParams }: PageProps) {
  const next = safeRedirect(searchParams.next, '/dashboard')
  const profile = await getCurrentProfile()
  if (!profile) redirect(`/login?redirect=${encodeURIComponent(`/verify-phone?next=${encodeURIComponent(next)}`)}`)
  if (!profile.pendingPhone || !isWhatsAppConfigured()) redirect(next)

  return (
    <>
      <AuthHeader
        eyebrow="Confirm your phone"
        title="One last step."
        subtitle="Enter the code we send on WhatsApp. No message, or it expired? You can send a new one."
      />
      <VerifyPhoneForm phone={formatPhone(profile.pendingPhone)} next={next} />
    </>
  )
}
