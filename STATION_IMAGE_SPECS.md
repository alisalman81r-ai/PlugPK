# Station image specs

Exact sizes for the station photos we are creating for the website.
Every number below was read from the site's code (file and line given), not guessed.

---

## 1. The one size to create

| Setting | Value |
|---|---|
| **Size** | **2000 × 1500 px** |
| **Shape** | **4:3, landscape** (wider than tall) |
| **Format** | JPG, PNG or WebP (the site converts everything to WebP itself) |
| **File size** | under **4 MB** |
| **Safe zone** | the **centre 1500 × 1125 px**: keep the charger, the car and the signage inside it |

Why 2000 × 1500:

- The upload code shrinks any photo so its longest side is at most **2000 px**, then saves it as WebP at quality 82.
  Anything bigger is thrown away ([upload-store.ts:115](src/lib/db/upload-store.ts#L115), [upload-store.ts:165-166](src/lib/db/upload-store.ts#L165-L166)).
- Files over **4 MB** are refused ([upload-store.ts:61](src/lib/db/upload-store.ts#L61)).
- The station's main photo is **4:3** on phones and tablets, and the admin photo manager also shows **4:3**.

Why the safe zone matters: the site **crops** the same photo into 4:3, 16:9, 16:10, 11:8 and square boxes (table below).
It crops from the centre. Anything outside the centre 1500 × 1125 px can be cut off in some places.

---

## 2. Where the photo appears, and how it is cropped

The **first photo** of a station is its **cover**. The map, the lists and the "related stations" cards show only the cover.

| Where on the site | Shape | Largest size on screen | Crop | Code |
|---|---|---|---|---|
| Station page, main photo (phone/tablet) | 4:3 | 720 px wide | fills box, edges cut | [PhotoGallery.tsx:111](src/components/station/PhotoGallery.tsx#L111) |
| Station page, main photo (desktop) | 16:9 | 720 px wide | fills box, top/bottom cut | [PhotoGallery.tsx:111](src/components/station/PhotoGallery.tsx#L111) |
| Full-screen viewer (lightbox) | 16:9 box | 896 px wide | **whole photo shown, not cut** | [PhotoGallery.tsx:263-270](src/components/station/PhotoGallery.tsx#L263-L270) |
| Gallery thumbnails | 88 × 64 px (11:8) | 88 px | fills box | [PhotoGallery.tsx:194](src/components/station/PhotoGallery.tsx#L194) |
| Lightbox thumbnails | 64 × 48 px (4:3) | 64 px | fills box | [PhotoGallery.tsx:285](src/components/station/PhotoGallery.tsx#L285) |
| "Related stations" card (cover) | 16:10 | 420 px wide | fills box, zooms on hover | [RelatedStations.tsx:122-127](src/components/station/RelatedStations.tsx#L122-L127) |
| Map preview card (cover) | square, 80 × 80 px | 80 px | fills box | [StationPreviewCard.tsx:68](src/components/map/StationPreviewCard.tsx#L68) |
| Map station list (cover) | square, 72 × 72 px | 72 px | fills box | [StationList.tsx:132](src/components/map/StationList.tsx#L132) |
| Map search results (cover) | square, 44 × 44 px | 44 px | fills box | [MapSearchBar.tsx:258](src/components/map/MapSearchBar.tsx#L258) |
| Admin photo manager | 4:3 | 320 px wide | fills box | [StationPhotoManager.tsx:130](src/components/admin/StationPhotoManager.tsx#L130) |
| Link preview (WhatsApp, Facebook…) | uses the cover as is | — | — | [station/[slug]/page.tsx:108](src/app/(main)/station/[slug]/page.tsx#L108) |

What the crops do to a 2000 × 1500 photo:

| Crop | Part of the photo that stays |
|---|---|
| 4:3 | all of it |
| 16:10 | 2000 × 1250 (125 px cut from top and bottom) |
| 16:9 | 2000 × 1125 (about 188 px cut from top and bottom) |
| Square | 1500 × 1500 (250 px cut from left and right) |

The part that survives **every** crop is the centre **1500 × 1125 px**. That is the safe zone.

---

## 3. What each photo should look like

**The cover (photo 1)** is seen tiny (44–80 px square) on the map, so it must still read at that size:

- One clear subject in the centre: the charger, with a car plugged in if possible.
- Plain, uncluttered background.
- Daylight or well-lit night, no heavy dark areas.

**Photos 2, 3…** (optional) can show other angles: the charger close up, the parking bays, the entrance.

**Do not put in any photo:**

- Text, captions, watermarks or logos added on top.
- Another company's branding or another website's name.
- Map pins, Google Maps buttons or any screenshot of a map app.
- Portrait (tall) framing. Existing portrait photos in `public/images/stations/` (for example `dha-charging-hub-3.jpg`, 1200 × 1600) lose most of the picture when cropped to 16:9.

---

## 4. Folder and file names

One folder per station, named with the station's **slug** (the last part of its page address, `/station/<slug>`).
Photo 1 is the cover.

```
station-images/
  <station-slug>/
    <station-slug>-1.jpg   ← cover
    <station-slug>-2.jpg
    <station-slug>-3.jpg
```

This follows the names already used in `public/images/stations/`, for example `mall-road-ev-hub-1.jpg`, `mall-road-ev-hub-2.jpg`.

---

## 5. Line to add to every Codex / image prompt

```
Output: landscape 4:3, 2000 x 1500 px. Keep the charger and the car inside
the centre 1500 x 1125 px. No text, no logos, no watermark, no map or app UI.
```

If the image model cannot make exactly 2000 × 1500, make the closest landscape size,
then crop/resize to 2000 × 1500 before uploading.

---

## 6. Checks before uploading a photo

- [ ] 2000 × 1500 px, landscape
- [ ] under 4 MB
- [ ] subject inside the centre 1500 × 1125 px
- [ ] still recognisable at 44 × 44 px (shrink it and look)
- [ ] no text, logos, watermarks or map UI
- [ ] saved as `<slug>-<n>` in the station's own folder
