// src/app/invoice/[id]/PrintButton.tsx
'use client'

/** Print, or "Save as PDF" from the browser's print dialog. Hidden on paper. */
export function PrintButton() {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="inline-flex h-11 items-center rounded-full bg-ink px-5 text-sm font-semibold text-white transition-opacity hover:opacity-90 print:hidden"
    >
      Print or save as PDF
    </button>
  )
}
