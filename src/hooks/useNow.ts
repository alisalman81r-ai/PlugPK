// src/hooks/useNow.ts
'use client'

import { useEffect, useState } from 'react'

/**
 * The current time, for anything a component shows that depends on it ("2 min
 * ago", "check-in opens at", "grace period over"), updated every `everyMs`.
 *
 * Null on the server and on the browser's first render, so both render the
 * same thing and hydration never sees a mismatch because a minute ticked over
 * between the server rendering the page and the browser picking it up.
 */
export function useNow(everyMs = 30_000): number | null {
  const [now, setNow] = useState<number | null>(null)
  useEffect(() => {
    setNow(Date.now())
    const timer = window.setInterval(() => setNow(Date.now()), everyMs)
    return () => window.clearInterval(timer)
  }, [everyMs])
  return now
}
