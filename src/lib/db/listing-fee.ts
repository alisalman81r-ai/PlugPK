// src/lib/db/listing-fee.ts
import 'server-only'

import type { PaymentMethod } from '@/lib/listing-application'

/**
 * What a listing costs and where the money goes.
 *
 * Both come from the environment, not from code. The fee defaults to the
 * Standard plan already published on /partners (PKR 4,999); an account number
 * has no default at all, because a made-up one would send a partner's money
 * nowhere. A method appears on the payment step only once its details are set,
 * and with none set the step says payment is unavailable rather than inventing
 * somewhere to pay.
 *
 *   LISTING_FEE_PKR                     whole rupees, default 4999
 *   PAYMENT_BANK_NAME                   e.g. Meezan Bank
 *   PAYMENT_BANK_ACCOUNT_TITLE
 *   PAYMENT_BANK_ACCOUNT_NUMBER
 *   PAYMENT_BANK_IBAN                   optional
 *   PAYMENT_JAZZCASH_NUMBER  / PAYMENT_JAZZCASH_TITLE
 *   PAYMENT_EASYPAISA_NUMBER / PAYMENT_EASYPAISA_TITLE
 */

const DEFAULT_FEE_PKR = 4999

export interface PaymentAccount {
  method: PaymentMethod
  /** Bank name, or the wallet's name. */
  provider: string
  accountTitle: string
  accountNumber: string
  iban: string | null
}

const env = (name: string) => process.env[name]?.trim() || null

export function getListingFee(): number {
  const raw = Number(env('LISTING_FEE_PKR'))
  return Number.isInteger(raw) && raw > 0 ? raw : DEFAULT_FEE_PKR
}

/*
  ── Whether a listing has to pay the fee at all ──────────────────────────

  Only while somewhere to pay is configured. With no payment account set, the
  payment step is hidden from the signup and application pages, an application
  is complete once the owner's CNIC is in, and an operator can approve it
  without a payment. Setting any PAYMENT_* account brings the step and the
  requirement back on the next deploy, with nothing else to change.
*/
export function isListingFeeRequired(): boolean {
  return getPaymentAccounts().length > 0
}

export function getPaymentAccounts(): PaymentAccount[] {
  const accounts: PaymentAccount[] = []

  const bankNumber = env('PAYMENT_BANK_ACCOUNT_NUMBER')
  const bankTitle = env('PAYMENT_BANK_ACCOUNT_TITLE')
  if (bankNumber && bankTitle) {
    accounts.push({
      method: 'bank',
      provider: env('PAYMENT_BANK_NAME') ?? 'Bank transfer',
      accountTitle: bankTitle,
      accountNumber: bankNumber,
      iban: env('PAYMENT_BANK_IBAN'),
    })
  }

  for (const [method, provider] of [
    ['jazzcash', 'JazzCash'],
    ['easypaisa', 'Easypaisa'],
  ] as const) {
    const number = env(`PAYMENT_${method.toUpperCase()}_NUMBER`)
    const title = env(`PAYMENT_${method.toUpperCase()}_TITLE`)
    if (number && title) {
      accounts.push({ method, provider, accountTitle: title, accountNumber: number, iban: null })
    }
  }

  return accounts
}
