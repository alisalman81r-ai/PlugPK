// src/data/brand-dealer-links.ts
//
// Each brand's own Pakistani website and dealer locator, for "Where to buy".
//
// Only the pages the dealer research actually read (the source_url values in
// data/dealers.json) — no URL is listed here on the strength of looking right.
// A brand missing from this map simply gets no official-site links.
//
// These are links OUT to the brand. plugpk is not any brand's official site or
// a dealer, and the section says so wherever these appear.

export interface BrandDealerLinks {
  /** The brand's own Pakistani website. */
  site: string
  /** Its dealer locator or dealer-network page, where it has one. */
  locator?: string
}

export const BRAND_DEALER_LINKS: Record<string, BrandDealerLinks> = {
  MG: { site: 'https://mgmotors.com.pk/', locator: 'https://mgmotors.com.pk/dealer-locator' },
  Toyota: { site: 'https://toyota-indus.com/', locator: 'https://toyota-indus.com/find-a-dealer' },
  Honda: { site: 'https://www.honda.com.pk/', locator: 'https://www.honda.com.pk/dealer-network' },
  Hyundai: { site: 'https://hyundai-nishat.com/', locator: 'https://hyundai-nishat.com/find-a-dealer/' },
  Kia: { site: 'https://kia-luckymotorcorp.com/', locator: 'https://kia-luckymotorcorp.com/find-a-dealer/' },
  Changan: { site: 'https://www.changan.com.pk/', locator: 'https://www.changan.com.pk/dealer.php' },
  Deepal: { site: 'https://deepal.com.pk/' },
  Chery: { site: 'https://www.cherypakistan.com/', locator: 'https://www.cherypakistan.com/dealership/' },
  'iCAUR (Chery)': { site: 'https://icaurpk.com/', locator: 'https://icaurpk.com/find-dealer/' },
  Jetour: { site: 'https://jetour.com.pk/', locator: 'https://jetour.com.pk/dealers' },
  Honri: { site: 'https://honripakistan.com/', locator: 'https://honripakistan.com/dealer/' },
  BYD: { site: 'https://byd-mega.com/', locator: 'https://byd-mega.com/byd-locations' },
  BMW: { site: 'https://www.bmw-pakistan.com/', locator: 'https://www.bmw-pakistan.com/find-us/' },
  MINI: { site: 'https://www.mini-pakistan.com/', locator: 'https://www.mini-pakistan.com/find-us/' },
  'Mercedes-Benz': {
    site: 'https://shahnawazltd-mercedesbenz.com/',
    locator: 'https://shahnawazltd-mercedesbenz.com/location/',
  },
  XPeng: { site: 'https://xpengpakistan.com/' },
  GUGO: { site: 'https://gugomotors.com/' },
}

/** "MG" → "MG Pakistan", for link text; brands whose name already carries it are left alone. */
export function brandPakistanName(brand: string): string {
  return `${brand.replace(/\s*\(.*\)$/, '')} Pakistan`
}
