// src/app/(main)/privacy/page.tsx
import type { Metadata } from 'next'
import Link from 'next/link'

import { LegalPage, type LegalSection } from '@/components/shared/LegalPage'
import { SITE_CONFIG } from '@/lib/constants'

export const metadata: Metadata = {
  title: 'Privacy Policy',
  description:
    'What the plugpk website and app collect, why, who it is shared with, how long it is kept, and how to delete your account.',
  alternates: { canonical: '/privacy' },
}

/*
  Written from what the code stores and sends, checked on 25 November 2026,
  for the website and for the Android / iOS app (the Flutter app on the
  mobile_app branch). Written to cover what Google Play (Data safety, User
  Data policy) and the App Store (5.1.1, 5.1.1(v) account deletion) ask a
  privacy policy to say. Facts it rests on:

  - tables: User (name, email, phone, password hash, city, avatar, vehicle,
    signupSource, lastAppActiveAt), AuthIdentity (Google / Apple subject and
    email), SavedStation, SavedRoute, UserVehicle, Review, CommunityPost,
    Comment, PostLike (posts carry photos in the posts upload bucket), ClubMember, ChargerBooking (payer name, reference,
    receipt, vehicle, charge levels, check-in, session, invoice, refund),
    StationRequest, ChargerFaultReport, Business, ListingApplication (CNIC
    number only: REQUIRED_DOCUMENTS is empty), ListingPayment, PayoutAccount,
    BusinessTeamMember (invitee email), BusinessActivity, EVService (contact
    name, role, phone, email, WhatsApp), MeetingRequest, BusinessDailyStat,
    EmailToken (hashed codes), RateLimit (SHA-256 of the IP), AppEvent (what
    each account does, with its email);
  - receipts, payout QR codes and identity documents live in the database and
    are served only to the owner, the host concerned and staff; uploaded
    images are re-encoded by sharp without their metadata (GPS included);
  - cookies: plugpk_session, the short-lived OAuth state cookie, and the
    business-portal mode cookie; browser storage for favourite cars, compare,
    post drafts and the last car used to book;
  - emails (Resend): sign-up and password codes, team invitations;
  - app permissions: location while in use, camera (photos, QR check-in),
    photo library / files; no analytics, advertising, crash-reporting or
    Firebase SDK in the website or the app; Google Fonts runtime fetching is
    off in the app;
  - processors: Vercel (hosting, Vercel Blob), the PostgreSQL host, Resend,
    Google and Apple (sign-in), OpenFreeMap (web tiles), Esri ArcGIS (app
    tiles), Photon by komoot (place search), OSRM at routing.openstreetmap.de
    (routes), OpenStreetMap Nominatim (address from a pin), Google Maps
    (Navigate, and the website map when NEXT_PUBLIC_MAP_ENGINE is google);
  - account deletion: deleteMyAccount (account-deletion-actions.ts) removes
    the account and everything it added, including its listings.

  Keep it in step when any of that changes, and have it reviewed by a lawyer.
*/

const EMAIL = SITE_CONFIG.email
const Mail = () => <a href={`mailto:${EMAIL}`}>{EMAIL}</a>

const SECTIONS: LegalSection[] = [
  {
    id: 'summary',
    title: 'In short',
    body: (
      <>
        <p>
          plugpk, meaning the plugpk website and the plugpk app for Android and iOS, is operated by{' '}
          <strong>Qubit Dynamics</strong>. This policy explains what we collect when you use either of them, why, and
          what you can do about it. Questions go to <Mail />.
        </p>
        <ul>
          <li>We collect what you give us to run your account, your bookings and your listings.</li>
          <li>
            We do not sell your information, we do not show advertising, and we use no analytics or advertising
            trackers.
          </li>
          <li>Your password is stored only as a one-way hash, so nobody at plugpk can read it.</li>
          <li>CNIC numbers and payment receipts are kept privately and are never shown publicly.</li>
          <li>You can delete your account, and everything you added to plugpk, yourself at any time.</li>
        </ul>
      </>
    ),
  },
  {
    id: 'collect',
    title: 'What we collect',
    body: (
      <>
        <p>
          <strong>Your account:</strong> your name, email address, mobile number and password (stored as a hash). If you
          sign in with Google or Apple, we receive from them an identifier for your account, the email address they
          report and, when they share it, your name; no password. If you add them: your city, a profile picture and the
          cars you drive. We also record whether the account was made on the website or in the app, and when it last
          used the app.
        </p>
        <p>
          <strong>What you save and post:</strong> saved stations and routes (start, destination, stops, car and battery
          level), reviews, community posts with any photos you add to them on the website, comments and likes, and the
          clubs you join.
        </p>
        <p>
          <strong>When you book a charger:</strong> the charger, date and time, your car and charge levels if you give
          them, how you paid, the name on the payment, the transaction ID and the receipt you upload. As the booking
          goes ahead: when you checked in and how, the charging session as the host records it (start and end, energy
          delivered and the amount charged), the invoice number, and any refund the host sends. Questions or slot
          changes you send to a station, and fault reports you make about a charger (what is wrong and your note).
        </p>
        <p>
          <strong>If you list a charger:</strong> the business name and type, contact phone number, website, address and
          map location, opening hours, charger details and photos, prices and booking rules. To check a listing, the
          owner’s CNIC number. Only the number is asked for, not photos of the card. If a listing fee applies, the
          payments you report and their receipts. If you take bookings, the bank or wallet account drivers pay into
          (account title and number, IBAN, and a QR code if you add one). If you invite people to help run your listing,
          their name and email address, and a record of who changed what on the listing.
        </p>
        <p>
          <strong>If you list an EV service:</strong> the service details, address and location, and the contact name,
          role, phone number, WhatsApp number, email address and website you give.
        </p>
        <p>
          <strong>If you request a meeting</strong> from the Partner Up page: your name, company, email address, phone
          number, preferred date and time, and your note.
        </p>
        <p>
          <strong>Listing activity:</strong> how often a listing is viewed and how often drivers ask for directions to
          it, counted as daily totals for the partner. These counts are not linked to who viewed it.
        </p>
        <p>
          <strong>Activity and security records:</strong> a record of what each account does on plugpk (for example
          signing up or in, posting, reviewing, saving, booking or changing a listing), with the account and its email
          address, which plugpk staff can see; the one-time codes we email you, stored only as a hash and expired after
          use; and a one-way hash of your IP address, used to limit repeated requests. We do not store your IP address
          itself.
        </p>
      </>
    ),
  },
  {
    id: 'permissions',
    title: 'App permissions',
    body: (
      <>
        <p>The app asks for each of these only when you use the feature that needs it, and works without them:</p>
        <ul>
          <li>
            <strong>Location (while you use the app):</strong> to show real distances to chargers, to start a route from
            where you are, and to place your listing on the map.
          </li>
          <li>
            <strong>Camera:</strong> to take a profile photo or photos of the chargers you list, and, for hosts, to scan
            a driver’s check-in QR code.
          </li>
          <li>
            <strong>Photos and files:</strong> to choose pictures for your profile and listings, and to attach a payment
            receipt.
          </li>
        </ul>
      </>
    ),
  },
  {
    id: 'use',
    title: 'How we use it',
    body: (
      <ul>
        <li>to run your account and remember what you have saved;</li>
        <li>
          to send the codes that confirm your email address and reset your password, and the invitations you send to
          your team;
        </li>
        <li>to suggest chargers that fit your car and plan routes around its range;</li>
        <li>to pass a booking, a question or a fault report to the host of the charger, and to show you its status;</li>
        <li>to show your reviews, posts and comments;</li>
        <li>to check a partner’s identity and listing before it goes live, and to show approved listings;</li>
        <li>to keep plugpk secure, stop abuse and answer reports.</li>
      </ul>
    ),
  },
  {
    id: 'public',
    title: 'What other people can see',
    body: (
      <>
        <p>
          Your name, profile picture and the car you drive appear beside your reviews, posts and comments. Your mobile
          number, city and saved items are not shown to other users, and your email address is shown only to the hosts
          described below.
        </p>
        <p>
          <strong>Bookings, questions and fault reports:</strong> the host of the charger (the partner who runs it and
          the people on their team, or the plugpk team for a station plugpk runs itself) sees your name and email
          address with your booking, a question you send or a fault you report. For a booking the host also sees your
          car, the name on the payment, the transaction ID and your receipt. A charger’s public page shows that a driver
          reported a problem and when, without saying who. Drivers booking a charger see the account the host has chosen
          to be paid into, including its QR code.
        </p>
        <p>
          <strong>Listings:</strong> for an approved charger listing, the business name, address, location, chargers,
          photos, prices, opening hours, contact phone number and website are public. For a home charger this includes
          where it is, and you are told so before you submit. For a service listing, its phone number, WhatsApp number,
          email address and website are public. CNIC numbers and listing-fee receipts are seen only by plugpk staff
          checking them, and are never published.
        </p>
      </>
    ),
  },
  {
    id: 'location',
    title: 'Your location',
    body: (
      <>
        <p>
          <strong>Near me</strong> on the website map uses your location on your device to sort chargers by distance; it
          is not sent to plugpk. Both the website and the app send your location to us only in the two cases below.
        </p>
        <p>
          <strong>Starting a route from where you are</strong> sends that point, with the rest of the route, to our
          server and the routing service below so the route can be drawn on roads. It is stored only if you save the
          route.
        </p>
        <p>
          <strong>“Use my current location” on a listing form</strong> sends the point to our server, which asks
          OpenStreetMap’s address service (Nominatim) for the address there so the form can be filled in. The point is
          stored as the listing’s location when you submit.
        </p>
        <p>
          Photos you upload have their hidden metadata removed before they are stored, including the GPS location a
          phone camera adds.
        </p>
      </>
    ),
  },
  {
    id: 'cookies',
    title: 'Cookies and storage on your device',
    body: (
      <>
        <p>The website uses three cookies, all needed for it to work:</p>
        <ul>
          <li>
            a sign-in cookie that keeps you signed in. It is signed, cannot be read by scripts on the page, and is
            removed when you sign out;
          </li>
          <li>a short-lived cookie used only while you sign in with Google or Apple;</li>
          <li>a cookie that remembers which side of the business portal (chargers or services) you last used.</li>
        </ul>
        <p>
          Your browser also keeps, on your device only, your favourite cars, the cars you are comparing, an unfinished
          community post, the last car you booked with, and whether the business-portal sidebar is collapsed. The app
          keeps your sign-in, settings and a copy of your account, cars, saved items, routes, reviews, posts and
          comments on your phone, so it opens quickly; “Clear this phone” in the app removes that copy. We use no
          advertising, analytics or tracking cookies, and neither the website nor the app contains an analytics or
          advertising service.
        </p>
      </>
    ),
  },
  {
    id: 'sharing',
    title: 'Who we share it with',
    body: (
      <>
        <p>
          We do not sell or rent your information. Besides the people described above (hosts, for your bookings), it is
          processed by the services that run plugpk:
        </p>
        <ul>
          <li>
            Vercel, which hosts the website and stores uploaded photos such as listing photos and profile pictures;
          </li>
          <li>our database host, which stores the database, including receipts;</li>
          <li>Resend, which sends our emails (it receives the recipient’s email address and the message);</li>
          <li>Google and Apple, if you choose to sign in with them, under their own privacy policies;</li>
          <li>
            OpenFreeMap (the website’s map) and Esri ArcGIS (the app’s map), which serve map images. They see the area
            you are viewing, not who you are;
          </li>
          <li>
            Photon by komoot, which receives the place name you type into a route search; OSRM
            (routing.openstreetmap.de), which receives the points of a route to draw it on roads; and OpenStreetMap
            Nominatim, which receives the point you use to fill in a listing’s address. None of them receives who you
            are.
          </li>
        </ul>
        <p>
          When you press Navigate, the destination opens in Google Maps, and when the website’s map is shown with Google
          Maps, Google serves it; both are under Google’s privacy policy. A WhatsApp link opens WhatsApp. We may also
          disclose information if the law requires it.
        </p>
      </>
    ),
  },
  {
    id: 'keep',
    title: 'How long we keep it',
    body: (
      <>
        <p>
          We keep your information for as long as your account is open. Removing a car, saved station or saved route
          deletes it straight away. Email codes expire after 10 minutes and cannot be used twice. A hashed IP address is
          kept with a request counter that starts again after a short time window.
        </p>
        <p>
          A meeting request made without an account is kept until you ask us to delete it. A record of actions taken by
          plugpk staff is kept for accountability; where staff acted on your account it can include your name and email
          address.
        </p>
      </>
    ),
  },
  {
    id: 'delete',
    title: 'Deleting your account',
    body: (
      <>
        <p>
          You can delete your account yourself: sign in on the website, open{' '}
          <Link href="/dashboard/settings">Account settings</Link> and choose <strong>Delete my account</strong>, then
          confirm with your password (or by typing DELETE if you signed up with Google or Apple). You can also write to{' '}
          <Mail /> from the email address on the account and we will delete it for you.
        </p>
        <p>Deleting your account removes it from plugpk straight away, together with everything you added:</p>
        <ul>
          <li>
            your profile, email address, mobile number, password, profile picture and linked Google or Apple sign-in;
          </li>
          <li>your reviews, community posts and their photos, comments and likes;</li>
          <li>your saved stations, cars, routes, club memberships, bookings, questions and fault reports;</li>
          <li>any charger listing you own, with its photos, reviews, bookings, payment records and team;</li>
          <li>any service listing you own;</li>
          <li>
            your place on anyone else’s team. Your name is removed from that listing’s change history, though replies
            you sent to drivers’ questions there keep the name they were sent with;
          </li>
          <li>your meeting requests and your account’s activity records.</li>
        </ul>
        <p>
          This cannot be undone. In the app, “Delete my account” opens this page on the website; the copy the app keeps
          on your phone is removed with “Clear this phone” or by uninstalling the app. An account with staff access has
          its access removed by another administrator first.
        </p>
      </>
    ),
  },
  {
    id: 'rights',
    title: 'Your choices',
    body: (
      <p>
        You can change your name, mobile number, city, picture and cars, and connect or disconnect Google and Apple
        sign-in, from your account settings at any time. To get a copy of your information or correct something you
        cannot edit yourself, write to <Mail /> from the email address on the account.
      </p>
    ),
  },
  {
    id: 'security',
    title: 'Security',
    body: (
      <p>
        Passwords are hashed with scrypt and a unique salt, sessions are signed and sent only over HTTPS, payment
        receipts can be opened only by the account they belong to, the host concerned and staff, a host’s payout QR code
        is visible only to the host and staff until the listing is approved, and access to the admin portal is limited
        to staff accounts. No system is perfectly secure, so please use a password you do not use anywhere else.
      </p>
    ),
  },
  {
    id: 'children',
    title: 'Children',
    body: (
      <p>
        plugpk is meant for drivers and businesses and is not directed at children. If you believe a child has given us
        their information, write to <Mail /> and we will delete it.
      </p>
    ),
  },
  {
    id: 'changes',
    title: 'Changes to this policy',
    body: (
      <p>
        If what we collect or how we use it changes, we will update this page and the date at the top. Significant
        changes will be announced on the website and in the app. See also our{' '}
        <Link href="/terms">Terms and Conditions</Link>.
      </p>
    ),
  },
  {
    id: 'contact',
    title: 'Contact',
    body: (
      <p>
        plugpk is operated by Qubit Dynamics. For anything about your information or this policy, write to <Mail />.
      </p>
    ),
  },
]

export default function PrivacyPage() {
  return (
    <LegalPage
      eyebrow="Legal"
      title="Privacy Policy"
      intro="What the plugpk website and app collect, why, who it is shared with, how long it is kept, and how to delete your account."
      updated="25 November 2026"
      sections={SECTIONS}
    />
  )
}
