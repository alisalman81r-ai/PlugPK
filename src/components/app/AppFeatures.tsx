// src/components/app/AppFeatures.tsx

import { SectionHead, Hl, WRAP } from '@/components/v2/ui'
import { cn } from '@/lib/utils'

import { AppIcon, type AppIconName } from './app-icons'
import s from './app.module.css'

/**
 * Everything the app does, as a bento grid of cards (landing-v2 app.html
 * .app-feats). Size ranks the features: the map is the large dark card, the
 * planners and the community are wide, the rest single. Each card rises in on
 * scroll ([data-reveal], MotionProvider).
 *
 * One line per card: the screens above (AppJourney) show the detail, so
 * these only name what each feature does. Two figures are counted rather
 * than copied: the cars in the catalogue and the cities with an owner club,
 * so the cards cannot drift from the pages they describe.
 */

const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten']

/** "eight", as the design writes it, up to ten; a figure beyond that. */
function inWords(n: number) {
  return WORDS[n] ?? n.toLocaleString('en-PK')
}

function Top({ icon, tag }: { icon: AppIconName; tag: string }) {
  return (
    <div className={s.top}>
      <span className={s.ico}>
        <AppIcon name={icon} />
      </span>
      <span className={s.tag}>{tag}</span>
    </div>
  )
}

function Chips({ items, on, small = false, label }: { items: string[]; on?: string; small?: boolean; label?: string }) {
  return (
    <ul className={cn(s.chips, small && s.chipsSm)} aria-label={label}>
      {items.map((item) => (
        <li key={item} className={item === on ? s.on : undefined}>
          {item}
        </li>
      ))}
    </ul>
  )
}

/* The map card's illustration: a route between three pins over a dot field. */
function MapArt() {
  const bolt = 'M18.6 4.5 8.5 18h6.8l-1.9 9.5L23.5 14h-6.8z'
  const pin = 'M16 44s14-13 14-24A14 14 0 0 0 2 20c0 11 14 24 14 24z'
  return (
    <div className={s.art} aria-hidden="true">
      <svg viewBox="0 0 520 170" preserveAspectRatio="xMidYMid meet">
        <defs>
          <pattern id="af-dots" width="14" height="14" patternUnits="userSpaceOnUse">
            <circle cx="1.4" cy="1.4" r="1.4" fill="#D4FF3A" fillOpacity=".22" />
          </pattern>
          <filter id="af-glow" x="-20%" y="-50%" width="140%" height="200%">
            <feGaussianBlur stdDeviation="5" />
          </filter>
          <radialGradient id="af-fade" cx="50%" cy="50%" r="60%">
            <stop offset="0" stopColor="#fff" />
            <stop offset="1" stopColor="#fff" stopOpacity="0" />
          </radialGradient>
          <mask id="af-mask">
            <rect width="520" height="170" fill="url(#af-fade)" />
          </mask>
        </defs>
        <rect width="520" height="170" fill="url(#af-dots)" mask="url(#af-mask)" />
        <path
          d="M40 132C140 132 160 66 258 72S410 40 480 34"
          fill="none"
          stroke="#fff"
          strokeOpacity=".18"
          strokeWidth="2"
          strokeDasharray="6 8"
          strokeLinecap="round"
        />
        <path d="M40 132C140 132 160 66 258 72" fill="none" stroke="#D4FF3A" strokeWidth="6" strokeLinecap="round" filter="url(#af-glow)" opacity=".7" />
        <path d="M40 132C140 132 160 66 258 72" fill="none" stroke="#D4FF3A" strokeWidth="3" strokeLinecap="round" />
        <g transform="translate(24 92)">
          <path d={pin} fill="#1C1F24" stroke="#fff" strokeOpacity=".22" />
          <path d={bolt} transform="translate(7.04 11.04) scale(.56)" fill="#D4FF3A" />
        </g>
        <g transform="translate(238 22) scale(1.25)">
          <path d={pin} fill="#D4FF3A" />
          <path d={bolt} transform="translate(7.04 11.04) scale(.56)" fill="#0B0C0E" />
        </g>
        <g transform="translate(464 -6)">
          <path d={pin} fill="#1C1F24" stroke="#fff" strokeOpacity=".22" />
          <path d={bolt} transform="translate(7.04 11.04) scale(.56)" fill="#D4FF3A" />
        </g>
      </svg>
    </div>
  )
}

export interface AppFeaturesProps {
  /** Cars in the catalogue (/cars). */
  carCount: number
  /** Cities with at least one owner club (/community/clubs). */
  clubCities: number
}

export function AppFeatures({ carCount, clubCities }: AppFeaturesProps) {
  return (
    <section
      id="features"
      data-theme="dark"
      // tucked up under the journey's rounded white foot, and rounded at its own foot over the light close (AppCta)
      className="relative z-[1] -mt-12 scroll-mt-[var(--nav-h)] rounded-b-[32px] bg-ink pb-[clamp(96px,10vw,140px)] pt-[calc(clamp(80px,9vw,128px)+48px)] text-white sm:rounded-b-[48px]"
    >
      <div className={WRAP}>
        <SectionHead
          dark
          eyebrow="Everything in the app"
          title={
            <>
              Twelve features, <Hl dark>one app.</Hl>
            </>
          }
          lead="From finding a charger to planning the drive and talking to other owners, this is what the plugpk app does."
        />

        <ul className={s.grid}>
          {/* the one dark, volt card: the feature everything else leads to */}
          <li className={cn(s.feat, s.hero)} data-reveal="">
            <Top icon="map" tag="Charge" />
            <h3>Every charger on one map</h3>
            <p>Chargers across Pakistan, filtered by connector, speed, rating and ports free.</p>
            <MapArt />
            <Chips label="Map filters" on="CCS2" items={['CCS2', 'Type 2', 'CHAdeMO', 'Type 1', '4★ and up', 'Free now']} />
            <dl className={s.bands} aria-label="Charging speeds">
              <div>
                <dt>Slow</dt>
                <dd>up to 7 kW</dd>
              </div>
              <div>
                <dt>Fast</dt>
                <dd>7–50 kW</dd>
              </div>
              <div>
                <dt>Rapid</dt>
                <dd>50–150 kW</dd>
              </div>
              <div>
                <dt>Ultra</dt>
                <dd>150 kW+</dd>
              </div>
            </dl>
          </li>

          <li className={cn(s.feat, s.wide)} data-reveal="">
            <Top icon="route" tag="Plan" />
            <h3>Plan a long drive around your range</h3>
            <p>Two cities, your car and your charge: the stops are placed for you.</p>
            <ol className={s.steps}>
              <li>
                <b>Leave</b>
                <span>on your charge</span>
              </li>
              <li>
                <b>Charge</b>
                <span>stops placed for your car</span>
              </li>
              <li>
                <b>Arrive</b>
                <span>above a 10% reserve</span>
              </li>
            </ol>
          </li>

          <li className={s.feat} data-reveal="">
            <Top icon="plug" tag="Charge" />
            <h3>Know a charger before you go</h3>
            <p>Ports free, peak power and driver reviews before you set off.</p>
          </li>

          <li className={s.feat} data-reveal="">
            <Top icon="search" tag="Charge" />
            <h3>One search for everything</h3>
            <p>A city, charger, car or service, straight from one box.</p>
          </li>

          <li className={cn(s.feat, s.wide)} data-reveal="">
            <Top icon="calc" tag="Charge" />
            <h3>Charging time and cost</h3>
            <p>The time, energy, rupees and range added for any charge, AC or DC.</p>
            <div className={s.rows}>
              <div>
                <span>AC</span>
                <Chips small items={['3.7 kW', '7.4 kW', '11 kW', '22 kW']} />
              </div>
              <div>
                <span>DC</span>
                <Chips small items={['30 kW', '60 kW', '120 kW', '180 kW']} />
              </div>
            </div>
          </li>

          <li className={cn(s.feat, s.wide)} data-reveal="">
            <Top icon="gauge" tag="Plan" />
            <h3>Check any quoted range</h3>
            <p>Any quoted range in everyday driving, a Pakistani summer and at 120 km/h.</p>
            <Chips small label="Range tests" on="WLTP" items={['EPA', 'WLTP', 'NEDC', 'CLTC']} />
          </li>

          <li className={s.feat} data-reveal="">
            <Top icon="car" tag="Choose" />
            <h3>Every EV, priced in rupees</h3>
            <p>{carCount.toLocaleString('en-PK')} models, sorted by price, range, battery or power.</p>
          </li>

          <li className={s.feat} data-reveal="">
            <Top icon="scale" tag="Choose" />
            <h3>Compare up to three cars</h3>
            <p>Price, range, battery and charging time side by side.</p>
          </li>

          <li className={s.feat} data-reveal="">
            <Top icon="battery" tag="Choose" />
            <h3>Set the car you drive</h3>
            <p>Routes, charge times and ranges all use its real figures.</p>
          </li>

          <li className={s.feat} data-reveal="">
            <Top icon="wrench" tag="Connect" />
            <h3>EV services near you</h3>
            <p>Dealers, service centres, installers and roadside help, by city.</p>
          </li>

          <li className={cn(s.feat, s.wide)} data-reveal="">
            <Top icon="users" tag="Connect" />
            <h3>Ask people who already drive one</h3>
            <p>
              Trip reports, tips and reviews from other owners
              {clubCities > 0 ? `, and owner clubs in ${inWords(clubCities)} ${clubCities === 1 ? 'city' : 'cities'}` : ''}.
            </p>
            <Chips small label="Post categories" items={['Trip reports', 'Charging', 'Buying advice', 'Vehicle reviews', 'EV news']} />
          </li>

          <li className={cn(s.feat, s.wide)} data-reveal="">
            <Top icon="user" tag="Connect" />
            <h3>Your account, your way</h3>
            <p>Saved stations, routes, clubs and your theme, in one place.</p>
            <Chips small label="In your account" items={['Saved stations', 'Saved routes', 'My clubs', 'My reviews', 'Dark theme']} />
          </li>
        </ul>
      </div>
    </section>
  )
}
