// src/components/admin/ReviewQueue.tsx
'use client'

import * as React from 'react'


/**
 * Optimistic review state for one post in the community queue.
 *
 * Marking a post reviewed used to wait for the whole round trip — the write,
 * the audit row, then a re-render of the entire page against a database in
 * another region — before anything on screen changed, which read as a frozen
 * button. Now the click is answered at once: the tick and the "Not reviewed"
 * badge go. The post keeps its place: the list is newest first whether a post
 * is reviewed or not. The save carries on in the background and is rolled
 * back with a message if it fails.
 */

interface ReviewState {
  reviewed: boolean
  setReviewed: (value: boolean) => void
}

const ReviewContext = React.createContext<ReviewState | null>(null)

export function useReviewState(): ReviewState | null {
  return React.useContext(ReviewContext)
}

export function ReviewQueueItem({
  initiallyReviewed,
  className,
  children,
}: {
  initiallyReviewed: boolean
  className?: string
  children: React.ReactNode
}) {
  const [reviewed, setReviewed] = React.useState(initiallyReviewed)
  // When the server's fresh render arrives it is the truth again.
  React.useEffect(() => setReviewed(initiallyReviewed), [initiallyReviewed])

  const value = React.useMemo(() => ({ reviewed, setReviewed }), [reviewed])

  return (
    <ReviewContext.Provider value={value}>
      <article className={className}>
        {children}
      </article>
    </ReviewContext.Provider>
  )
}

/** The design's amber "Not reviewed" pill, gone the moment the tick is pressed. */
export function NotReviewedBadge() {
  const state = useReviewState()
  if (state?.reviewed) return null
  return <span className="pill pill--warn">Not reviewed</span>
}
