// src/app/fonts.ts
//
// The three typefaces, defined once so every root — the site layout and the
// global error page, which renders without it — loads the same files.
import localFont from 'next/font/local'

/**
 * The landing-v2 type system: Poppins for the interface, Power Grotesk for
 * display, JetBrains Mono for numbers, units and labels.
 *
 * ── Why these are local files and not next/font/google ─────────────────
 *
 * They were fetched from fonts.googleapis.com at compile time until that proved
 * unreliable here: TLS on this machine is intercepted by antivirus, Node's
 * connections are intermittently aborted, and the loader's answer to a failed
 * download is three retries and then silence. scripts/fetch-fonts.mjs pulls
 * the latin-subset files into src/app/fonts/, and next/font/local self-hosts
 * and preloads them exactly as the Google loader did.
 *
 * ── Weights ────────────────────────────────────────────────────────────
 *
 *   Poppins 400, 500, 600, 700. font-extrabold and font-black resolve to 700
 *   — see the fontWeight note in tailwind.config.ts.
 *
 *   Power Grotesk 400 only: it is the one weight licensed. Heavier display
 *   weights are drawn with the pg-medium and pg-bold stroke utilities, and
 *   font-synthesis is off so the browser never smears a fake bold over it.
 */
/*
 * The raw faces below set --font-poppins and --font-power-grotesk. The stacks
 * the site actually uses, --font-sans and --font-display, are built from them
 * in globals.css with JetBrains Mono's digits in front (see `digits` below),
 * so every number on the site is set in JetBrains Mono whatever the text
 * around it is set in.
 */
export const poppins = localFont({
  variable: '--font-poppins',
  display: 'swap',
  src: [
    { path: './fonts/poppins-400.woff2', weight: '400', style: 'normal' },
    { path: './fonts/poppins-500.woff2', weight: '500', style: 'normal' },
    { path: './fonts/poppins-600.woff2', weight: '600', style: 'normal' },
    { path: './fonts/poppins-700.woff2', weight: '700', style: 'normal' },
  ],
})

/* Power Grotesk Regular (Power Type Foundry), from landing-v2/assets/fonts. */
export const powerGrotesk = localFont({
  variable: '--font-power-grotesk',
  display: 'swap',
  src: [{ path: './fonts/power-grotesk-400.woff2', weight: '400', style: 'normal' }],
})

// Supplies --font-jetbrains for the `font-mono` utility. Without it that
// variable is undefined and every mono style falls back to generic monospace.
export const jetbrainsMono = localFont({
  variable: '--font-jetbrains',
  display: 'swap',
  src: [
    { path: './fonts/jetbrains-mono-400.woff2', weight: '400', style: 'normal' },
    { path: './fonts/jetbrains-mono-500.woff2', weight: '500', style: 'normal' },
    { path: './fonts/jetbrains-mono-600.woff2', weight: '600', style: 'normal' },
    { path: './fonts/jetbrains-mono-700.woff2', weight: '700', style: 'normal' },
  ],
})

/*
  JetBrains Mono's 0 has a dot in its counter, and it is the only zero the font
  has: the `zero` feature changes nothing. These files hold JetBrains Mono's own
  0 at each weight with that dot removed — nothing else — and the face is
  limited to U+0030, so the browser takes only the zero from it. Because it
  does not cover the space character, it is never the "first available font",
  so line height and every other glyph still come from JetBrains Mono.
  Derived from JetBrains Mono, SIL Open Font License 1.1.
*/
export const plainZero = localFont({
  variable: '--font-plain-zero',
  display: 'swap',
  adjustFontFallback: false,
  declarations: [{ prop: 'unicode-range', value: 'U+0030' }],
  src: [
    { path: './fonts/plain-zero-400.woff2', weight: '400', style: 'normal' },
    { path: './fonts/plain-zero-500.woff2', weight: '500', style: 'normal' },
    { path: './fonts/plain-zero-600.woff2', weight: '600', style: 'normal' },
    { path: './fonts/plain-zero-700.woff2', weight: '700', style: 'normal' },
    { path: './fonts/plain-zero-800.woff2', weight: '800', style: 'normal' },
  ],
})

/*
  Numbers in JetBrains Mono, everywhere. The same JetBrains Mono files, limited
  to the digits 0–9, placed first in the Poppins and Power Grotesk stacks
  (globals.css). The browser takes only the digits from it; letters, spaces,
  punctuation and the line height still come from the face behind it — the
  same unicode-range technique as plainZero above, which goes in front of
  this one so a 0 is undotted here too. Same files as jetbrainsMono, so
  nothing extra is downloaded.
*/
export const digits = localFont({
  variable: '--font-digits',
  display: 'swap',
  adjustFontFallback: false,
  declarations: [{ prop: 'unicode-range', value: 'U+0030-0039' }],
  src: [
    { path: './fonts/jetbrains-mono-400.woff2', weight: '400', style: 'normal' },
    { path: './fonts/jetbrains-mono-500.woff2', weight: '500', style: 'normal' },
    { path: './fonts/jetbrains-mono-600.woff2', weight: '600', style: 'normal' },
    { path: './fonts/jetbrains-mono-700.woff2', weight: '700', style: 'normal' },
  ],
})

/** The CSS variables for every face, for an <html> className. */
export const fontVariables = [poppins, powerGrotesk, jetbrainsMono, plainZero, digits].map((font) => font.variable).join(' ')
