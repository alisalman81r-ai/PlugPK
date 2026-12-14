// src/components/app/AppCta.tsx

import Image from 'next/image'

import { WRAP } from '@/components/v2/ui'
import { cn } from '@/lib/utils'

import { AppIcon } from './app-icons'
import s from './app.module.css'

/**
 * The close of /app: one ink bar on chalk, between the dark features and the
 * footer. The line and the two stores on the left; from lg up, three app
 * screens fanned out on the right, rising over the bar's top edge, so the bar
 * does not end in an empty half.
 *
 * The store badges are not links: the app is not in the stores yet, and a
 * badge that goes nowhere would be worse than one that says so. When it is,
 * they become links to the listings.
 *
 * The screens are decoration here — the same four are shown and described in
 * the journey above (AppJourney) — so they are hidden from assistive tech.
 *
 * It carried a QR code to this page until 12 November 2026; that was removed
 * on request. (The qrcode package is in the project again, but for booking
 * check-in QR codes — src/app/api/check-in-qr — not for this band.)
 */

const STORES = ['App Store', 'Google Play']

const FAN = [
  { src: '/images/app/screen-2.jpeg', pos: s.getCardLeft },
  { src: '/images/app/screen-3.jpeg', pos: s.getCardRight },
  { src: '/images/app/screen-1.jpeg', pos: s.getCardMid },
]

export function AppCta() {
  return (
    <section id="get-the-app" data-theme="light" aria-labelledby="cta-title" className={s.ctaBand}>
      <div className={WRAP}>
        <div className={s.getBar} data-theme="dark" data-reveal="">
          <div className={cn('min-w-0', s.getCopy)}>
            <h2 id="cta-title" className={s.getTitle}>
              Charge smarter. <em>Drive further.</em>
            </h2>
            <p className={s.getSub}>Download the plugpk app, coming soon to iPhone and Android.</p>

            <ul className={s.getStores} aria-label="App stores">
              {STORES.map((store) => (
                <li key={store} className={s.getStore}>
                  <AppIcon name="phone" />
                  <span>
                    <small>Coming soon to</small>
                    <b>{store}</b>
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <div className={s.getFan} aria-hidden="true">
            {FAN.map((screen) => (
              <figure key={screen.src} className={cn(s.getCard, screen.pos)}>
                <Image src={screen.src} alt="" width={1280} height={1600} sizes="200px" quality={85} />
              </figure>
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}
