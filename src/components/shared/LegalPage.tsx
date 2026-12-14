// src/components/shared/LegalPage.tsx
import Link from 'next/link'

import { Hl, PageHero, WRAP } from '@/components/v2/ui'
import { cn } from '@/lib/utils'

import { LegalToc } from './LegalToc'

/**
 * The layout shared by /terms and /privacy, in the landing-v2 language: the
 * ink page hero (title with its last word in volt, the intro, the date),
 * then the clauses on chalk — a sticky contents card beside one white sheet
 * of numbered sections, each with an anchor so a clause can be linked to.
 */

export interface LegalSection {
  id: string
  title: string
  body: React.ReactNode
}

export interface LegalPageProps {
  eyebrow: string
  title: string
  intro: string
  updated: string
  sections: LegalSection[]
}

/** "Terms and Conditions" → "Terms and" + volt "Conditions". */
function splitTitle(title: string) {
  const at = title.lastIndexOf(' ')
  return at === -1 ? { head: '', tail: title } : { head: title.slice(0, at + 1), tail: title.slice(at + 1) }
}

/** Body copy: lists, links and emphasis in the account pages' type. */
export const LEGAL_PROSE =
  'space-y-4 text-base leading-[1.7] text-muted [&_a]:font-semibold [&_a]:text-ink [&_a]:underline [&_a]:decoration-volt [&_a]:decoration-2 [&_a]:underline-offset-4 [&_a:hover]:bg-volt-tint [&_li]:pl-1 [&_strong]:font-semibold [&_strong]:text-ink [&_ul]:list-disc [&_ul]:space-y-2 [&_ul]:pl-5 [&_ul]:marker:text-fog'

export function LegalPage({ eyebrow, title, intro, updated, sections }: LegalPageProps) {
  const { head, tail } = splitTitle(title)
  const isTerms = title.startsWith('Terms')
  // Only what the contents card needs: section bodies are JSX and stay on the server.
  const tocSections = sections.map(({ id, title: sectionTitle }) => ({
    id,
    title: sectionTitle,
  }))

  return (
    <div>
      <PageHero
        back={{ href: '/', label: 'Home' }}
        lift={false}
        eyebrow={eyebrow}
        title={
          <>
            {head}
            <Hl dark>{tail}</Hl>
          </>
        }
        sub={intro}
        note={
          <span className="font-mono text-xs uppercase tracking-[0.14em] text-white/55">Last updated {updated}</span>
        }
      />

      <section data-theme="light" className="bg-chalk py-[clamp(48px,6vw,88px)]">
        <div className={cn(WRAP, 'grid gap-8 lg:grid-cols-[17rem_minmax(0,1fr)] lg:gap-10')}>
          <LegalToc sections={tocSections} />

          <div className="min-w-0 rounded-[28px] border border-ink/10 bg-white px-[clamp(20px,4vw,56px)] py-[clamp(12px,2vw,24px)] shadow-e1">
            {sections.slice(0, -1).map((section, index) => (
              <Clause key={section.id} section={section} index={index} />
            ))}

            {/*
              The last clause and the note below it are given at least a
              screen's height on wide screens, so the last clause can scroll up
              under the header like every other one: picking 15 in the contents
              then brings clause 15 to the top instead of stopping short with
              an earlier clause still in place.
            */}
            <div className="lg:min-h-[calc(100vh-var(--nav-h)-64px)]">
              {sections.length > 0 ? (
                <Clause section={sections[sections.length - 1]!} index={sections.length - 1} />
              ) : null}

              <p className="max-w-[46rem] border-t border-ink/10 py-8 text-[15px] text-muted">
                Questions about this page? Write to{' '}
                <a
                  href="mailto:support@qubitdynamics.ai"
                  className="font-semibold text-ink underline decoration-volt decoration-2 underline-offset-4"
                >
                  support@qubitdynamics.ai
                </a>
                . See also the{' '}
                <Link
                  href={isTerms ? '/privacy' : '/terms'}
                  className="font-semibold text-ink underline decoration-volt decoration-2 underline-offset-4"
                >
                  {isTerms ? 'Privacy Policy' : 'Terms and Conditions'}
                </Link>
                .
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}

/** One numbered clause, with an anchor that lands it just under the sticky header. */
function Clause({ section, index }: { section: LegalSection; index: number }) {
  return (
    <section
      id={section.id}
      className={cn(
        'max-w-[46rem] scroll-mt-[calc(var(--nav-h)+24px)] border-ink/10 py-8',
        index === 0 ? 'border-t-0' : 'border-t',
      )}
    >
      <h2 className="m-0 flex items-baseline gap-3 font-display text-[clamp(24px,2.4vw,30px)] leading-[1.15] text-ink">
        <span className="font-mono text-sm font-semibold tabular-nums text-volt-ink">
          {String(index + 1).padStart(2, '0')}
        </span>
        {section.title}
      </h2>
      <div className={cn('mt-4', LEGAL_PROSE)}>{section.body}</div>
    </section>
  )
}
