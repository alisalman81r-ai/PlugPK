// src/lib/bookings-live.ts

/**
 * Whether drivers can book charger slots on plugpk.
 *
 * Off for now: every way into booking is hidden — the Book a slot buttons and
 * section, the map's "Bookable online" filter, My bookings and Charging
 * history, the business portal's Bookings and Payout accounts, the booking
 * advance and booking-only fees on Pricing, and the admin Bookings page — and
 * the server refuses new bookings, slot changes and availability questions.
 * Nothing is deleted: listings keep their booking settings and existing
 * bookings stay in the database.
 *
 * To bring bookings back, set this to true. Nothing else needs changing.
 */
export const BOOKINGS_LIVE = false

/** What the server says when a booking action is tried while bookings are off. */
export const BOOKINGS_OFF_MESSAGE = 'Booking a slot is not available right now.'
