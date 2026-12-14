// src/components/dashboard/SignInMethods.tsx
'use client'

import { useRouter } from 'next/navigation'
import * as React from 'react'

import { ProviderIcon } from '@/components/auth/ProviderButtons'
import { disconnectProvider, type SignInMethods as Methods } from '@/lib/db/sign-in-methods-actions'
import type { ProviderId } from '@/lib/oauth/providers-public'
import { cn } from '@/lib/utils'

import { ICheck, ISpin } from './acct-icons'
import { abtn, ErrorNote, PANEL, PANEL_H2, PANEL_SUB } from './dash-ui'

/**
 * Settings → Sign-in methods: the account's email and password, and its
 * Google / Apple connections, each connected or disconnected here. The server
 * refuses to remove an account's last way in; this only shows what it says.
 */

const PROVIDER_NAME: Record<ProviderId, string> = { google: 'Google', apple: 'Apple' }

type Note = { tone: 'ok' | 'bad'; text: string } | null

function Row({ title, detail, children }: { title: string; detail: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ink/10 py-4 last:border-b-0">
      <div className="min-w-0">
        <p className="text-[15px] font-semibold text-ink">{title}</p>
        <div className="mt-0.5 truncate text-sm text-muted">{detail}</div>
      </div>
      <div className="flex flex-wrap items-center gap-2">{children}</div>
    </div>
  )
}

export function SignInMethods({ methods, returnTo, flash }: { methods: Methods; returnTo: string; flash?: Note }) {
  const router = useRouter()
  const [note, setNote] = React.useState<Note>(flash ?? null)
  const [busy, setBusy] = React.useState<string | null>(null)

  const disconnect = async (provider: ProviderId) => {
    setBusy(provider)
    setNote(null)
    const result = await disconnectProvider(provider).catch(() => ({
      ok: false,
      message: 'We could not reach the server. Check your connection and try again.',
    }))
    setBusy(null)
    if (!result.ok) {
      setNote({ tone: 'bad', text: result.message ?? 'Could not disconnect it.' })
      return
    }
    setNote({ tone: 'ok', text: `${PROVIDER_NAME[provider]} disconnected.` })
    router.refresh()
  }

  const providers = (['google', 'apple'] as const).filter(
    (provider) => methods.available.includes(provider) || methods.linked.some((row) => row.provider === provider),
  )

  return (
    <section id="sign-in" className={cn(PANEL, 'scroll-mt-28')}>
      <h2 className={PANEL_H2}>Sign-in methods</h2>
      <p className={PANEL_SUB}>The ways you can get into this account. Keep at least two, so losing one never locks you out.</p>

      <div className="mt-4">
        <Row title="Email and password" detail={methods.hasPassword ? methods.email : `${methods.email} · no password yet — choose one below`} />

        {providers.map((provider) => {
          const linked = methods.linked.find((row) => row.provider === provider)
          return (
            <Row
              key={provider}
              title={PROVIDER_NAME[provider]}
              detail={
                linked ? (
                  <span className="inline-flex items-center gap-1.5">
                    <ICheck size={14} className="text-[#12804a]" />
                    Connected{linked.email ? ` · ${linked.email}` : ''}
                  </span>
                ) : (
                  'Not connected'
                )
              }
            >
              {linked ? (
                <button type="button" disabled={busy === provider} onClick={() => void disconnect(provider)} className={abtn('plain', 'sm')}>
                  {busy === provider ? <ISpin /> : null}
                  <span>Disconnect</span>
                </button>
              ) : (
                <a href={`/api/auth/${provider}/start?link=1&redirect=${encodeURIComponent(returnTo)}`} className={abtn('line', 'sm')}>
                  <ProviderIcon provider={provider} size={16} />
                  <span>Connect</span>
                </a>
              )}
            </Row>
          )
        })}
      </div>

      {note ? (
        note.tone === 'bad' ? (
          <ErrorNote className="mt-4">{note.text}</ErrorNote>
        ) : (
          <p role="status" className="mt-4 flex items-start gap-2 text-sm text-[#12804a]">
            <ICheck size={16} className="mt-0.5 shrink-0" />
            <span>{note.text}</span>
          </p>
        )
      ) : null}
    </section>
  )
}
