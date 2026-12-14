// src/app/apple-icon.tsx
import { ImageResponse } from 'next/og'

/**
 * The home-screen icon iOS asks for. It wants a PNG — Safari ignores an SVG
 * apple-touch-icon — so this draws the same mark as icon.svg (the navbar
 * LogoMark) at 180px.
 * iOS rounds the corners itself, so the tile is square.
 */
// Edge, not Node: Next 14's Node build of next/og resolves its bundled font
// through fileURLToPath, which throws "Invalid URL" on Windows and fails the
// build there. The Edge build ships the same renderer as wasm and works on
// every platform; the image is cached after its first request either way.
export const runtime = 'edge'

export const size = { width: 180, height: 180 }
export const contentType = 'image/png'

export default function AppleIcon() {
  return new ImageResponse(
    (
      // The navbar LogoMark (src/components/ui/Logo.tsx): ink bolt on the volt
      // tile. iOS rounds the corners itself, so the tile here is square.
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: '#D4FF3A',
        }}
      >
        <svg width="150" height="150" viewBox="0 0 32 32">
          <path d="M18.6 4.5 8.5 18h6.8l-1.9 9.5L23.5 14h-6.8z" fill="#0B0C0E" />
        </svg>
      </div>
    ),
    size,
  )
}
