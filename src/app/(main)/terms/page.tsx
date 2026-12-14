// src/app/(main)/terms/page.tsx
import type { Metadata } from 'next'
import Link from 'next/link'

import { LegalPage, type LegalSection } from '@/components/shared/LegalPage'
import { SITE_CONFIG } from '@/lib/constants'

export const metadata: Metadata = {
  title: 'Terms and Conditions',
  description:
    'The terms for using the plugpk website and app as a driver, when booking a charger, and as a partner listing a charger or an EV service.',
  alternates: { canonical: '/terms' },
}

/*
  Plain-language terms written from what the website and the app actually do
  (checked against the code on 25 November 2026):

  - accounts: email or mobile number with a password, or Google / Apple;
    confirmed by a 6-digit emailed code; deleted by the member from Account
    settings, which removes everything the account added (account-deletion-
    actions.ts);
  - bookings: the driver pays an advance straight to the host and uploads
    the receipt; the host prices by kWh with an optional minimum charge and
    overstay fee; the cancellation, late-cancellation, grace and no-show rules
    in force are saved with the booking (ChargerBooking.policy); a booking not
    confirmed by its deadline is cancelled (booking-sweep.ts); check-in by QR;
    an invoice when the session is completed; refunds are sent by the host.
    A partner's charger is paid to the partner's account; one of the team's
    own stations is paid to plugpk's PAYMENT_* account
    (saveStationBookingSettings). No card payments are processed;
  - in the app, saving without an account stays on the phone (sync runs only
    when signed in);
  - partners: every listing is checked with the owner's CNIC number only
    (idTypeFor → cnic, no scans); a listing fee is charged only while one is
    configured (isListingFeeRequired); hosts can invite operators; charger
    status is what the host reports (charger-status.ts), not a hardware
    reading;
  - community: reports from comments, stations and listing photos.

  Section 'app-stores' carries the terms Apple asks of an app distributed
  with its own licence terms. They promise nothing the site does not do and
  should be reviewed by a lawyer before they are relied on.

  The section ids are linked to from elsewhere (/terms#partners from the
  business sign-up form and the footer), so keep them stable.
*/

const EMAIL = SITE_CONFIG.email
const Mail = () => <a href={`mailto:${EMAIL}`}>{EMAIL}</a>

const SECTIONS: LegalSection[] = [
  {
    id: 'about',
    title: 'About plugpk',
    body: (
      <>
        <p>
          plugpk is a guide to electric driving in Pakistan: a map of charging stations, a route planner, a car
          catalogue with prices and specifications, EV services, charging bookings with partner hosts, and a community
          for drivers. It is operated by <strong>Qubit Dynamics</strong> (“we”, “us”). These terms apply to the plugpk
          website and to the plugpk app for Android and iOS.
        </p>
        <p>
          By using plugpk you agree to these terms and to our <Link href="/privacy">Privacy Policy</Link>. If you do not
          agree, please do not use it.
        </p>
      </>
    ),
  },
  {
    id: 'accounts',
    title: 'Your account',
    body: (
      <>
        <p>
          You can browse without an account. On the website, saving stations and routes, keeping your cars, booking a
          charger, writing reviews, posting in the community and listing a business need one. In the app, stations,
          routes and cars you save without signing in are kept on your phone only. You sign in with your email address
          or mobile number and a password, or with Google or Apple. An account made with an email address is confirmed
          with a 6-digit code sent to that address before you can sign in.
        </p>
        <p>
          You agree to give accurate details, to keep your password private and not to share your account. You are
          responsible for what is done from it. One account works both as a driver and as a partner, on the website and
          in the app.
        </p>
        <p>
          <strong>Deleting your account.</strong> You can delete your account at any time from{' '}
          <Link href="/dashboard/settings">Account settings</Link>, or by writing to <Mail /> from the email address on
          the account. Deleting it removes your account and everything you added to plugpk, including your reviews,
          posts, bookings and any listing you own with that listing’s bookings. It cannot be undone. See{' '}
          <Link href="/privacy#delete">Deleting your account</Link> for the full list.
        </p>
      </>
    ),
  },
  {
    id: 'information',
    title: 'Information on plugpk',
    body: (
      <>
        <p>
          We work to keep station details, car prices and specifications accurate, but they come from manufacturers,
          dealers, station operators and public sources, and they change. Prices marked “indicative”, “introductory”,
          “promo” or “launch price” are not offers from plugpk, and on-road prices are estimates. Range, charging-time,
          running-cost and route figures are estimates too.
        </p>
        <p>
          A charger’s status (Available, Occupied, Reserved, Offline or Out of service) is what its host last reported,
          a booking running now, or a closure the host has set, shown with when it was reported. plugpk has no
          connection to any charger’s equipment. A Verified badge means the plugpk team checked the listing on the date
          shown.
        </p>
        <p>
          Always confirm a price with the dealer and check a charger before you rely on it for a journey. plugpk does
          not sell cars or electricity and is not responsible for a third party’s prices, service or equipment.
        </p>
      </>
    ),
  },
  {
    id: 'bookings',
    title: 'Booking a charger',
    body: (
      <>
        <p>
          Some chargers can be booked for a time slot. The host is whoever runs the charger: a partner, or the plugpk
          team for a station plugpk runs itself. The host sets the slots, the price per kWh, any minimum charge or
          overstay fee, and the advance. To book, you pay the advance to the bank account or mobile wallet shown on the
          booking form, then enter the transaction ID and upload the receipt. For a partner’s charger that account is
          the partner’s; for a station plugpk runs, it is plugpk’s.
        </p>
        <ul>
          <li>
            The host confirms or rejects the booking. A booking the host has not confirmed by the time shown is
            cancelled automatically.
          </li>
          <li>
            The rules for cancelling, arriving late and not arriving, including how much of the advance the host may
            keep, are shown before you book and are saved with your booking. Those saved rules apply to it.
          </li>
          <li>
            At the charger you check in, for example by showing your booking’s QR code. When the session ends, the host
            records it and you receive an invoice. The advance counts towards the bill.
          </li>
          <li>
            For a partner’s charger, plugpk does not set the price, does not receive, hold or process the payment, and
            takes no part of it: the advance, the charging bill and any refund are between you and the partner, and
            refunds are sent by the partner. For a station plugpk runs, plugpk is the host and sends any refund itself.
            plugpk does not process card payments.
          </li>
          <li>
            If something goes wrong, settle it with the host. If a host does not respond, tell us at <Mail />; we may
            suspend or remove the listing.
          </li>
          <li>
            Only upload a receipt for a payment you made yourself. A false or altered receipt can lead to your account
            being closed.
          </li>
        </ul>
      </>
    ),
  },
  {
    id: 'content',
    title: 'Reviews, posts and comments',
    body: (
      <>
        <p>What you post must be your own, honest and lawful. We do not tolerate objectionable content. Do not post:</p>
        <ul>
          <li>false or misleading reviews, including reviews of your own business or a competitor’s;</li>
          <li>abuse, harassment, threats, hate speech, sexual content or anyone’s private information;</li>
          <li>spam, advertising or links to unrelated sites;</li>
          <li>anything that infringes someone else’s rights or breaks the law.</li>
        </ul>
        <p>
          You keep ownership of what you post and give plugpk permission to show it on the website and in the app. We
          may remove content, and suspend or close an account, that breaks these rules. You can report a comment, a
          station or a listing photo from its page, and anything else by writing to <Mail />. Reports go to the plugpk
          team.
        </p>
      </>
    ),
  },
  {
    id: 'partners',
    title: 'Partners and business listings',
    body: (
      <>
        <p>
          A partner is anyone who lists a charger or an EV service. Every listing is checked by a person before it goes
          live, and we may decline, suspend or remove a listing that is inaccurate, unsafe or breaks these terms. By
          submitting a listing you confirm that:
        </p>
        <ul>
          <li>you own the business or charger, or are authorised to represent it;</li>
          <li>its address, location, chargers, prices and photos are accurate, and the photos are yours to share;</li>
          <li>the contact details you give may be shown publicly.</li>
        </ul>
        <p>
          <strong>Identity check.</strong> To list a charger you give the owner’s CNIC number. It is used only to check
          the listing and is never shown publicly.
        </p>
        <p>
          <strong>Listing fee.</strong> If a listing fee applies, the amount and how to pay it are shown on the sign-up
          form before you submit, and the payment is checked along with the listing. To discuss a partnership, request a
          meeting on <Link href="/partners">Partner Up</Link>.
        </p>
        <p>
          <strong>Taking bookings.</strong> If you take bookings, you give the account drivers pay the advance into, and
          it is shown to them on the booking form. You agree to honour the bookings you confirm, to charge the prices
          and follow the booking rules shown to the driver, to send any refund those rules call for, and to settle a
          rejected or cancelled booking with the driver yourself.
        </p>
        <p>
          <strong>Charger status.</strong> You agree to keep your chargers’ status and opening hours up to date, because
          drivers plan journeys around them.
        </p>
        <p>
          <strong>Your team.</strong> You can invite people to help run your listing. You are responsible for what they
          do on it, and you can remove them at any time.
        </p>
        <p>
          If you list a home charger, your home address and phone number will be shown publicly. You confirm this before
          you submit.
        </p>
      </>
    ),
  },
  {
    id: 'use',
    title: 'Using plugpk fairly',
    body: (
      <p>
        Do not try to break, overload or gain unauthorised access to the website or the app, scrape them in bulk, or use
        them to send unsolicited messages. Do not pretend to be someone else or a business you do not represent.
        Requests are rate-limited to protect the service.
      </p>
    ),
  },
  {
    id: 'ownership',
    title: 'Our content and photos',
    body: (
      <p>
        The plugpk name, logo, design and the catalogue as a whole belong to Qubit Dynamics. Photographs credited on a
        page belong to their authors and are used under the licence shown beside them; see{' '}
        <Link href="/credits">Data and image credits</Link>. You may link to any page and share it, but not copy the
        website or its data in bulk.
      </p>
    ),
  },
  {
    id: 'app-stores',
    title: 'The plugpk app',
    body: (
      <>
        <p>
          We grant you a personal, non-transferable right to use the plugpk app on devices you own or control, under
          these terms and the rules of the store you got it from (the Apple App Store or Google Play).
        </p>
        <p>
          These terms are between you and Qubit Dynamics, not Apple or Google. We alone are responsible for the app, its
          content, its maintenance and support, and for any claim about it, including product liability, legal or
          regulatory requirements, consumer protection law, and claims that it infringes someone else’s intellectual
          property. Apple and Google have no obligation to provide maintenance or support for it. If the app fails to
          meet a warranty that applies to it, you may tell Apple, and Apple will refund the app’s purchase price, if
          any; beyond that, Apple has no warranty obligation for the app.
        </p>
        <p>
          You confirm that you are not in a country under a United States government embargo, and are not on a United
          States government list of prohibited or restricted parties. Apple and its subsidiaries are third-party
          beneficiaries of these terms and may enforce them against you as they relate to the app.
        </p>
      </>
    ),
  },
  {
    id: 'liability',
    title: 'Liability',
    body: (
      <p>
        The website and the app are provided as they are. To the extent the law allows, Qubit Dynamics is not liable for
        loss caused by relying on information on plugpk (for example a charger that is out of service, a price that has
        changed or a journey that took longer than estimated), or for anything between a driver and a host, a dealer or
        a service provider. Nothing in these terms limits rights you have under Pakistani law that cannot be limited.
      </p>
    ),
  },
  {
    id: 'ending',
    title: 'Ending your use',
    body: (
      <p>
        You can stop using plugpk and delete your account at any time. We may suspend or close an account, or remove a
        listing, that breaks these terms.
      </p>
    ),
  },
  {
    id: 'changes',
    title: 'Changes to these terms',
    body: (
      <p>
        We may update these terms as plugpk changes. The date at the top of this page shows when they last changed. If a
        change is significant, we will say so on the website and in the app.
      </p>
    ),
  },
  {
    id: 'contact',
    title: 'Contact',
    body: (
      <p>
        plugpk is operated by Qubit Dynamics. For questions about these terms, or to report content, a listing or a
        booking, write to <Mail />. These terms are governed by the laws of Pakistan.
      </p>
    ),
  },
]

export default function TermsPage() {
  return (
    <LegalPage
      eyebrow="Legal"
      title="Terms and Conditions"
      intro="The rules for using the plugpk website and app: as a driver finding chargers and comparing cars, when you book a charger, and as a partner listing a charger or an EV service."
      updated="25 November 2026"
      sections={SECTIONS}
    />
  )
}
