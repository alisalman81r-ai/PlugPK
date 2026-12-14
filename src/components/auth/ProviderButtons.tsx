// src/components/auth/ProviderButtons.tsx
'use client'

import * as React from 'react'

import type { ProviderId } from '@/lib/oauth/providers-public'

import { authErrorMessage } from '@/lib/oauth/redirects'

import { Notice } from './form-ui'

/**
 * The other ways in, as two icon buttons side by side under the email form
 * on /login and /signup (below "Don't have an account?"): Google, Apple.
 *
 * Plain links to /api/auth/<provider>/start — a full page navigation, because
 * the provider's page has to be the top window. Which buttons appear is the
 * server's call (enabledProviders).
 */

/** A square icon-only button, side by side under the form. */
const ICON_BUTTON =
  'grid h-[52px] w-[72px] place-items-center rounded-[14px] border-[1.5px] border-ink/10 bg-white text-ink transition-[border-color,box-shadow,background-color] duration-200 hover:border-ink/30 focus-visible:outline-none focus-visible:shadow-focus'

export function ProviderIcon({ provider, size = 20 }: { provider: ProviderId; size?: number }) {
  if (provider === 'google') {
    // Google's four-colour "G", as their branding guidelines require it be shown.
    return (
      <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
        <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
        <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
        <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
        <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
      </svg>
    )
  }
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">
      <path d="M16.37 12.6c-.02-2.2 1.8-3.26 1.88-3.31-1.03-1.5-2.62-1.7-3.18-1.73-1.35-.14-2.64.8-3.33.8-.69 0-1.74-.78-2.87-.76-1.47.02-2.83.86-3.59 2.18-1.53 2.66-.39 6.6 1.1 8.76.73 1.06 1.6 2.24 2.73 2.2 1.1-.04 1.51-.71 2.84-.71 1.32 0 1.7.71 2.86.69 1.18-.02 1.93-1.07 2.65-2.13.84-1.22 1.18-2.41 1.2-2.47-.03-.01-2.29-.88-2.31-3.49zM14.2 6.13c.6-.73 1.01-1.75.9-2.76-.87.04-1.92.58-2.54 1.31-.56.65-1.05 1.69-.92 2.68.97.08 1.96-.49 2.56-1.23z" />
    </svg>
  )
}

export interface ProviderButtonsProps {
  providers: ProviderId[]
  redirectTo: string
  /** From ?auth_error= and ?auth_provider= after a failed round trip. */
  error?: { code: string | null; provider: string | null }
  /** The email-or-phone form; the icons sit below it. */
  children: React.ReactNode
}

export function ProviderButtons({ providers, redirectTo, error, children }: ProviderButtonsProps) {
  const message = authErrorMessage(error?.code, error?.provider)

  return (
    <>
      {message ? (
        <Notice tone="error" className="mb-5">
          {message}
        </Notice>
      ) : null}

      {children}

      {providers.length > 0 ? (
        <div className="mt-6">
          <div className="flex items-center gap-3 text-[13px] text-muted" aria-hidden="true">
            <span className="h-px flex-1 bg-ink/10" />
            or continue with
            <span className="h-px flex-1 bg-ink/10" />
          </div>
          <div className="mt-4 flex justify-center gap-3">
            {providers.map((provider) => {
              const name = provider === 'google' ? 'Google' : 'Apple'
              return (
                <a
                  key={provider}
                  href={`/api/auth/${provider}/start?redirect=${encodeURIComponent(redirectTo)}`}
                  aria-label={`Continue with ${name}`}
                  title={`Continue with ${name}`}
                  className={ICON_BUTTON}
                >
                  <ProviderIcon provider={provider} size={24} />
                </a>
              )
            })}
          </div>
        </div>
      ) : null}
    </>
  )
}
