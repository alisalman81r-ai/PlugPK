// src/lib/oauth/providers-public.ts

/**
 * The provider names, safe to import from client components. Everything that
 * touches credentials stays in providers.ts, which is server-only.
 */

export type ProviderId = 'google' | 'apple'
export const PROVIDERS: ProviderId[] = ['google', 'apple']
export const PROVIDER_LABEL: Record<ProviderId, string> = { google: 'Google', apple: 'Apple' }

export function isProviderId(value: unknown): value is ProviderId {
  return value === 'google' || value === 'apple'
}
