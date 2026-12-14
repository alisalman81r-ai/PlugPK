// src/lib/request-client.ts

/**
 * Which client a request came from, for the member activity feed.
 *
 * middleware.ts sets this header on every request to the mobile app's API
 * (/api/app/*), overwriting whatever the caller sent, and site-events.ts reads
 * it. A plain module, so the Edge middleware and the Node server share the
 * one name.
 *
 * It only ever labels an activity row "app" rather than "web"; it grants
 * nothing. A website Server Action is recognised by its own Next-Action header
 * first, so a browser cannot use this to change how its own actions are
 * labelled.
 */
export const CLIENT_HEADER = 'x-plugpk-client'
export const APP_CLIENT = 'app'
