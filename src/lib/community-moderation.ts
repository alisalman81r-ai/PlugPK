// src/lib/community-moderation.ts
//
// Reporting and blocking in the community, the parts both the browser and the
// server read. The reason ids are a contract with the mobile app, which sends
// them in `post.report` and `comment.report` (/api/app/sync): change one only
// together with the app.

export const REPORT_REASONS = [
  { id: 'spam', label: 'Spam' },
  { id: 'abuse', label: 'Abuse or harassment' },
  { id: 'wrong-info', label: 'Wrong charger information' },
  { id: 'other', label: 'Something else' },
] as const

export type ReportReason = (typeof REPORT_REASONS)[number]['id']

export type ReportTarget = 'post' | 'comment'

export function isReportReason(value: unknown): value is ReportReason {
  return REPORT_REASONS.some((reason) => reason.id === value)
}

export function reportReasonLabel(id: string): string {
  return REPORT_REASONS.find((reason) => reason.id === id)?.label ?? id
}

/** A member someone has blocked, for their blocked list. */
export interface BlockedMember {
  id: string
  name: string
}
