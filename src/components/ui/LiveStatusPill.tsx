// src/components/ui/LiveStatusPill.tsx
import { STATUS_LABEL, STATUS_TONE, type ShownStatus } from '@/lib/charger-status'
import { cn } from '@/lib/utils'

/**
 * A charger's status as a pill: the dot and the word. Never shown without the
 * line that says who reported it and when — see ChargerLive and the portals.
 */
export function LiveStatusPill({
  status,
  size = 'md',
  className,
}: {
  status: ShownStatus
  size?: 'sm' | 'md'
  className?: string
}) {
  const tone = STATUS_TONE[status]
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border font-semibold',
        size === 'sm' ? 'px-2 py-0.5 text-[11px]' : 'px-3 py-1 text-ui-sm',
        tone.pill,
        className,
      )}
    >
      <span aria-hidden="true" className={cn('rounded-full', size === 'sm' ? 'h-1.5 w-1.5' : 'h-2 w-2', tone.dot)} />
      {STATUS_LABEL[status]}
    </span>
  )
}
