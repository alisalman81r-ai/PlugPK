// src/components/layout/FooterReveal.tsx
'use client'

import * as React from 'react'

/**
 * Turns the footer's reveal on only near the end of the page.
 *
 * The reveal is the footer being `position: sticky; bottom: 0` under <main>,
 * so scrolling to the end lifts the page off it. Left sticky all the time, the
 * footer sits on screen under the page from the first paint, and the browser
 * has to give the whole of <main> its own compositing layer to draw it above
 * the footer: measured on a MacBook-sized screen at 2x, a layer 3024 × 11,558
 * device pixels on /community and 3024 × 18,172 on /app, with the footer
 * repainted on every scroll frame. That only happens at 960 × 780 and up,
 * which is where the scroll flicker on MacBooks was reported.
 *
 * So this sits at the bottom edge of <main> and sets data-footer-reveal on the footer
 * only while that edge is within a screen of the viewport. The switch happens
 * while <main> still covers the whole screen, so it cannot be seen; the CSS
 * that makes the footer sticky (globals.css, [data-site-footer][data-footer-reveal])
 * keeps the same size limits it always had.
 */
export function FooterReveal() {
  const ref = React.useRef<HTMLDivElement>(null)

  React.useEffect(() => {
    const edge = ref.current
    if (!edge || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(
      ([entry]) => {
        const footer = document.querySelector<HTMLElement>('[data-site-footer]')
        if (footer) footer.toggleAttribute('data-footer-reveal', Boolean(entry?.isIntersecting))
      },
      // a screen of slack below the viewport (and above, for a short page)
      { rootMargin: '100% 0px 100% 0px' },
    )
    observer.observe(edge)
    return () => observer.disconnect()
  }, [])

  return <div ref={ref} aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-px" />
}
