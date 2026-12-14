// src/components/app/AppHero.tsx

import { Btn, BtnArrow, Hl } from '@/components/v2/ui'

import { AppIcon, type AppIconName } from './app-icons'
import s from './app.module.css'

/**
 * The top of /app (landing-v2 app.html .phero): the title, the sub, a row of
 * what the app does, the two ways down the page, the "coming soon" line and
 * the stats strip.
 *
 * Built here rather than with <PageHero>, because the design puts the feature
 * pills between the sub and the buttons, and the "coming soon" line and the
 * stats after them — an order PageHero's slots do not have. The markup and
 * classes are PageHero's otherwise, and the entrance is MotionProvider's, from
 * the data-hero-* attributes.
 *
 * The figures are counted by the page from the same rows the rest of the site
 * reads (see app/(main)/app/page.tsx), not copied from the design, whose
 * numbers were a snapshot.
 */

const FEATURES: { icon: AppIconName; label: string }[] = [
  { icon: 'pin', label: 'Find a charger' },
  { icon: 'route', label: 'Plan a long drive' },
  { icon: 'gauge', label: 'Range converter' },
  { icon: 'car', label: 'Compare cars' },
  { icon: 'users', label: 'Community and services' },
]

export interface AppHeroProps {
  stats: { value: number; label: string }[]
}

export function AppHero({ stats }: AppHeroProps) {
  return (
    <section
      data-theme="dark"
      // above the journey, which tucks up under this rounded foot
      className="relative isolate z-[3] overflow-hidden rounded-b-[32px] bg-ink pb-[clamp(132px,13vw,176px)] pt-[clamp(44px,7vw,80px)] text-center text-white sm:rounded-b-[48px]"
    >
      <div
        aria-hidden="true"
        className="absolute inset-0 -z-[2] bg-[linear-gradient(rgba(255,255,255,.045)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,.045)_1px,transparent_1px)] bg-[length:56px_56px] bg-top [mask-image:radial-gradient(ellipse_80%_70%_at_50%_30%,#000_30%,transparent_75%)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-[260px] left-1/2 -z-[1] h-[700px] w-[1100px] -translate-x-1/2 rounded-full bg-[radial-gradient(closest-side,rgba(212,255,58,.14),transparent_70%)] blur-[10px]"
      />
      <div className="mx-auto grid w-[min(980px,calc(100%-2*clamp(16px,4vw,64px)))] justify-items-center">
        <h1 data-hero-title="" className="m-0 text-balance font-display text-[clamp(42px,5.6vw,88px)] leading-none">
          Experience <Hl dark>Our App</Hl>
        </h1>
        <p data-hero-item="" className="mt-6 max-w-[44rem] text-pretty text-[clamp(16px,1.25vw,18px)] leading-[1.65] text-white/70">
          The plugpk app puts Pakistan&rsquo;s EV charging map, a route planner built around your car&rsquo;s range and the EV
          community in your pocket. Take a look at the screens below, then everything it does.
        </p>

        <ul data-hero-item="" className={s.heroFeats} aria-label="What the app does">
          {FEATURES.map((feature) => (
            <li key={feature.label}>
              <AppIcon name={feature.icon} />
              {feature.label}
            </li>
          ))}
        </ul>

        <div data-hero-item="" className="mt-[34px] flex flex-wrap justify-center gap-3">
          <Btn href="#screens" variant="volt" size="lg">
            <AppIcon name="phone" />
            <span>See the screens</span>
            <BtnArrow />
          </Btn>
          <Btn href="#features" variant="ghostDark" size="lg" magnetic={false}>
            <AppIcon name="grid" />
            <span>See the features</span>
          </Btn>
        </div>

        <p data-hero-item="" className={s.heroSoon}>
          <i aria-hidden="true" />
          Coming soon to iOS and Android
        </p>

        <div data-hero-item="" className={s.stats}>
          {stats.map((stat) => (
            <div key={stat.label}>
              <b>{stat.value.toLocaleString('en-PK')}</b>
              <span>{stat.label}</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
