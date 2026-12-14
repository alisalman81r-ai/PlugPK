// src/hooks/useBlockedMembers.ts
'use client'

import { useEffect, useSyncExternalStore } from 'react'

import type { BlockedMember } from '@/lib/community-moderation'
import { getMyBlockedMembers, setUserBlock, type ModerationResult } from '@/lib/db/moderation-actions'

/**
 * Whom the signed-in member has blocked, shared by every component on the page.
 *
 * The community pages are cached and the same for everybody, so a blocked
 * member's posts and replies are hidden here in the browser after render (as
 * likes are filled in after render), not on the server. One list per page
 * load: the board, a post's replies and the settings panel all read it, and a
 * block or unblock anywhere updates all of them at once.
 */

interface State {
  members: BlockedMember[]
  ids: ReadonlySet<string>
  loaded: boolean
}

const EMPTY: State = { members: [], ids: new Set(), loaded: false }

let state: State = EMPTY
let request: Promise<void> | null = null
const listeners = new Set<() => void>()

function set(members: BlockedMember[]) {
  state = { members, ids: new Set(members.map((member) => member.id)), loaded: true }
  listeners.forEach((listener) => listener())
}

function load() {
  request ??= getMyBlockedMembers()
    .then(set)
    .catch(() => {
      // Nothing hidden is the safe failure; the next page load asks again.
      request = null
    })
  return request
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** Blocks or unblocks, and updates every list on the page when it worked. */
export async function changeBlock(member: BlockedMember, on: boolean): Promise<ModerationResult> {
  const result = await setUserBlock(member.id, on)
  if (result.ok) {
    set(on ? [member, ...state.members.filter((m) => m.id !== member.id)] : state.members.filter((m) => m.id !== member.id))
  }
  return result
}

/**
 * The blocked list. `enabled` is whether someone is signed in: signed out,
 * nothing is asked and nothing is hidden.
 */
export function useBlockedMembers(enabled: boolean): State {
  useEffect(() => {
    if (enabled) void load()
  }, [enabled])
  const current = useSyncExternalStore(subscribe, () => state, () => EMPTY)
  return enabled ? current : EMPTY
}
