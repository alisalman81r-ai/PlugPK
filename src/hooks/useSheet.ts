// src/hooks/useSheet.ts
'use client'

import { useCallback, useMemo, useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'

/**
 * A phone's bottom sheet over a map: lowered or raised, by a tap on its grab
 * zone or a drag that follows the finger and settles on the nearer state (or
 * the one a flick was heading for). Used by the Charge Map and the Route
 * Planner.
 *
 * `drag` is the finger's offset while dragging and null otherwise, so the
 * sheet can follow it without a transition and animate only on release.
 */
export function useSheet(initialOpen = false) {
  const [open, setOpen] = useState(initialOpen)
  const [drag, setDrag] = useState<number | null>(null)
  const start = useRef<{ y: number; t: number } | null>(null)

  const onPointerDown = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    if ((event.target as HTMLElement).closest('button, a, input')) return
    start.current = { y: event.clientY, t: performance.now() }
    event.currentTarget.setPointerCapture(event.pointerId)
    setDrag(0)
  }, [])

  const onPointerMove = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    if (!start.current) return
    setDrag(event.clientY - start.current.y)
  }, [])

  const onPointerUp = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    const from = start.current
    start.current = null
    setDrag(null)
    if (!from) return
    const dy = event.clientY - from.y
    const speed = dy / Math.max(1, performance.now() - from.t)
    if (Math.abs(dy) < 6) setOpen((value) => !value)
    else if (speed < -0.4 || dy < -60) setOpen(true)
    else if (speed > 0.4 || dy > 60) setOpen(false)
  }, [])

  const onPointerCancel = useCallback(() => {
    start.current = null
    setDrag(null)
  }, [])

  const grabProps = useMemo(
    () => ({ onPointerDown, onPointerMove, onPointerUp, onPointerCancel }),
    [onPointerDown, onPointerMove, onPointerUp, onPointerCancel],
  )

  return { open, setOpen, drag, grabProps }
}

/**
 * The sheet's translateY: raised to the top (following a drag down), lowered
 * to its peek (following a drag up), or out of sight.
 */
export function sheetTransform(sheet: { open: boolean; drag: number | null }, peek: number, hidden = false): string {
  if (hidden) return 'translateY(100%)'
  return sheet.open
    ? `translateY(${Math.max(0, sheet.drag ?? 0)}px)`
    : `translateY(calc(100% - ${peek}px + ${Math.min(0, sheet.drag ?? 0)}px))`
}
