// src/components/route/locate.ts
'use client'

import type { Coordinates } from '@/lib/types'

/**
 * The device's position, asked for only when the driver taps for it: a
 * permission prompt that appears on page load is one people dismiss out of
 * reflex, and a dismissed prompt is hard to get back.
 */
export function currentPosition(): Promise<Coordinates> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      reject(new Error('unsupported'))
      return
    }
    navigator.geolocation.getCurrentPosition(
      (position) => resolve({ lat: position.coords.latitude, lng: position.coords.longitude }),
      (error) => reject(error),
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 },
    )
  })
}

/** What to tell the driver when their position could not be had. */
export function locateMessage(error: unknown): string {
  if (typeof window !== 'undefined' && !window.isSecureContext) {
    return 'Your browser only shares location on a secure (https) page.'
  }
  const code = (error as GeolocationPositionError | undefined)?.code
  if (code === 1) return 'Location is blocked for this site. Allow it in your browser settings, or type a city.'
  if (code === 3) return 'Finding your location took too long. Try again, or type a city.'
  if ((error as Error | undefined)?.message === 'unsupported') return 'This browser cannot share your location. Type a city instead.'
  return 'Could not find your location. Try again, or type a city.'
}
