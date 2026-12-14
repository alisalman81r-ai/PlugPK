// src/components/admin/StationPhotoManager.tsx
'use client'

import Image from 'next/image'
import { useRouter } from 'next/navigation'
import * as React from 'react'

import { stationPhotoCredits } from '@/data/stationPhotoCredits'
import { setStationPhotos } from '@/lib/db/actions'
import { uploadStationPhoto } from '@/lib/db/upload-actions'
import { ACCEPTED_FORMATS, IMAGE_ACCEPT } from '@/lib/upload-urls'
import { cn } from '@/lib/utils'

import { FormCard, Ico, Note } from './network-kit'
import { runAction } from './run-action'

/**
 * A station's photographs: add, remove, reorder, choose the cover.
 *
 * The list is edited here and saved in one go with "Save photos", so an
 * operator can rearrange freely and leave without changing anything. The first
 * photo is the cover — the one the map card and the station page lead with.
 *
 * Uploading stores the file straight away (uploadStationPhoto) and adds it to
 * the unsaved list; setStationPhotos then writes the list and deletes any
 * uploaded file that was dropped. Researched photos under /images/stations are
 * only unlinked, never deleted, and keep their credit line on the live page.
 */

const MAX_MB = 4
const MAX_PHOTOS = 12

type Status = { kind: 'idle' } | { kind: 'busy'; label: string } | { kind: 'done'; message: string } | { kind: 'error'; message: string }

export function StationPhotoManager({ stationId, stationName, photos }: { stationId: string; stationName: string; photos: string[] }) {
  const router = useRouter()
  const inputRef = React.useRef<HTMLInputElement>(null)
  const [list, setList] = React.useState<string[]>(photos)
  const [status, setStatus] = React.useState<Status>({ kind: 'idle' })
  const busy = status.kind === 'busy'
  const dirty = JSON.stringify(list) !== JSON.stringify(photos)

  // A fresh server copy (after save or refresh) resets the working list.
  React.useEffect(() => setList(photos), [photos])

  const move = (i: number, to: number) =>
    setList((l) => {
      if (to < 0 || to >= l.length) return l
      const next = [...l]
      const [item] = next.splice(i, 1)
      next.splice(to, 0, item as string)
      return next
    })

  async function onFiles(event: React.ChangeEvent<HTMLInputElement>) {
    const files = [...(event.target.files ?? [])]
    event.target.value = ''
    if (!files.length) return
    const room = MAX_PHOTOS - list.length
    if (room <= 0) {
      setStatus({ kind: 'error', message: `A station can have up to ${MAX_PHOTOS} photos. Remove one first.` })
      return
    }
    const added: string[] = []
    for (const [n, file] of files.slice(0, room).entries()) {
      if (file.size > MAX_MB * 1024 * 1024) {
        setStatus({ kind: 'error', message: `${file.name} is ${(file.size / 1048576).toFixed(1)}MB. The limit is ${MAX_MB}MB.` })
        continue
      }
      setStatus({ kind: 'busy', label: `Uploading ${n + 1} of ${Math.min(files.length, room)}…` })
      const form = new FormData()
      form.set('file', file)
      const res: { ok: boolean; url?: string; message?: string } = await runAction(() => uploadStationPhoto(form))
      if (!res.ok || !res.url) {
        setStatus({ kind: 'error', message: res.message ?? `${file.name} could not be uploaded.` })
        continue
      }
      added.push(res.url)
    }
    if (added.length) {
      setList((l) => [...l, ...added])
      setStatus({ kind: 'done', message: `${added.length} photo${added.length === 1 ? '' : 's'} uploaded. Press Save photos to publish.` })
    }
  }

  async function save() {
    setStatus({ kind: 'busy', label: 'Saving…' })
    const res = await runAction(() => setStationPhotos(stationId, list))
    if (!res.ok) {
      setStatus({ kind: 'error', message: res.message ?? 'The photos could not be saved.' })
      return
    }
    setStatus({ kind: 'done', message: res.message ?? 'Photos saved.' })
    router.refresh()
  }

  return (
    <FormCard
      id="station-photos"
      title="Photos"
      sub="Shown on the station page and the map card. The first photo is the cover. Changes go live when you press Save photos."
      action={
        <>
          <input ref={inputRef} type="file" accept={IMAGE_ACCEPT} multiple hidden onChange={onFiles} disabled={busy} />
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={busy || list.length >= MAX_PHOTOS}
            className="inline-flex h-10 items-center gap-2 rounded-full bg-ink px-4 text-sm font-semibold text-white transition-colors hover:bg-ink/85 disabled:opacity-50 [&_svg]:h-4 [&_svg]:w-4"
          >
            <Ico name="img" />
            Upload photos
          </button>
        </>
      }
    >
      <div className="mt-[22px]">
        {list.length === 0 ? (
          <div className="grid place-items-center gap-1.5 rounded-2xl border-[1.5px] border-dashed border-ink/15 bg-paper px-6 py-10 text-center">
            <b className="text-[15px] text-ink">No photos yet</b>
            <small className="text-sm text-muted">The live page shows “No photos yet”. Upload one to give {stationName} a cover.</small>
          </div>
        ) : (
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {list.map((src, i) => {
              const credit = stationPhotoCredits[src]
              const uploaded = src.includes('/uploads/stations/')
              return (
                <li key={src} className="overflow-hidden rounded-2xl border border-ink/10 bg-white">
                  <div className="relative aspect-[4/3] bg-stone">
                    <Image src={src} alt={`${stationName}, photo ${i + 1}`} fill sizes="(max-width: 640px) 50vw, 320px" className="object-cover" />
                    {i === 0 ? (
                      <span className="absolute left-2 top-2 rounded-full bg-volt px-2.5 py-1 font-mono text-[11px] font-semibold uppercase tracking-[0.06em] text-ink">
                        Cover
                      </span>
                    ) : null}
                  </div>
                  <div className="grid gap-2 p-2.5">
                    <small className="truncate font-mono text-[11px] text-muted" title={src}>
                      {uploaded ? 'Uploaded' : credit ? `Photo: ${credit.source}` : 'Repository photo'}
                    </small>
                    <div className="flex flex-wrap gap-1.5">
                      {i > 0 ? (
                        <button type="button" onClick={() => move(i, 0)} disabled={busy} className={BTN}>
                          Make cover
                        </button>
                      ) : null}
                      <button type="button" onClick={() => move(i, i - 1)} disabled={busy || i === 0} className={BTN} aria-label={`Move photo ${i + 1} left`}>
                        ←
                      </button>
                      <button type="button" onClick={() => move(i, i + 1)} disabled={busy || i === list.length - 1} className={BTN} aria-label={`Move photo ${i + 1} right`}>
                        →
                      </button>
                      <button
                        type="button"
                        onClick={() => setList((l) => l.filter((x) => x !== src))}
                        disabled={busy}
                        className={cn(BTN, 'text-[#b23a0a] hover:border-[#b23a0a]')}
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                </li>
              )
            })}
          </ul>
        )}

        {status.kind === 'busy' ? <p className="mt-3 text-sm text-muted">{status.label}</p> : null}
        {status.kind === 'error' ? <Note>{status.message}</Note> : null}
        {status.kind === 'done' ? (
          <p role="status" className="mb-0 mt-3 rounded-xl border border-[rgba(53,208,127,.25)] bg-[rgba(53,208,127,.08)] px-3.5 py-2.5 text-sm text-[#0f6b3c]">
            {status.message}
          </p>
        ) : null}

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={save}
            disabled={busy || !dirty}
            className="inline-flex h-11 items-center rounded-full bg-ink px-5 text-sm font-semibold text-white transition-colors hover:bg-ink/85 disabled:opacity-40"
          >
            Save photos
          </button>
          {dirty ? (
            <button type="button" onClick={() => setList(photos)} disabled={busy} className="text-sm font-semibold text-muted underline-offset-4 hover:underline">
              Undo changes
            </button>
          ) : null}
          <small className="text-[13px] text-muted">
            {ACCEPTED_FORMATS}, up to {MAX_MB}MB each, {MAX_PHOTOS} at most. Landscape works best.
          </small>
        </div>
      </div>
    </FormCard>
  )
}

const BTN =
  'inline-flex h-8 items-center rounded-full border border-ink/15 bg-white px-2.5 text-xs font-semibold text-ink transition-colors hover:border-ink disabled:opacity-35'
