// scripts/verify-auth.ts
//
// Exercises the Google / Apple sign-in additions — ID tokens, Apple's client
// secret, the state cookie and account linking — the way verify-cars.ts
// exercises the catalogue.
//
//   npx tsx scripts/verify-auth.ts
//
// The pure parts (JWT checks, Apple's ES256 secret, the state cookie) need
// nothing. The database parts need DATABASE_URL and SESSION_SECRET (from
// .env), write a few rows under test-only email addresses, and remove them
// again. Exits non-zero on any failure.
//
// The modules under test import 'server-only', which throws outside Next's
// server bundle; it is stubbed below before anything loads them.

import { generateKeyPairSync, createSign, verify as cryptoVerify, randomUUID } from 'node:crypto'
import Module from 'node:module'

import type { Jwk } from '../src/lib/oauth/jwt'
import { looksLikeEmail, normalizePhone } from '../src/lib/phone'
import { withParam } from '../src/lib/oauth/redirects'

// 'server-only' → an empty module, for this process only.
const loader = Module as unknown as { _load: (request: string, ...rest: unknown[]) => unknown }
const originalLoad = loader._load
loader._load = (request, ...rest) => (request === 'server-only' ? {} : originalLoad(request, ...rest))

const lib = async () => ({
  ...(await import('../src/lib/oauth/jwt')),
  ...(await import('../src/lib/oauth/state')),
})

let failures = 0
let passes = 0
function check(name: string, ok: boolean, detail?: unknown) {
  if (ok) {
    passes++
    console.log(`  ok    ${name}`)
  } else {
    failures++
    console.log(`  FAIL  ${name}`, detail ?? '')
  }
}

// ─── Phone numbers (sign in with email or phone) ────────

function phoneTests() {
  console.log('\nPhone numbers')
  const good: [string, string][] = [
    ['0300 1234567', '+923001234567'],
    ['03001234567', '+923001234567'],
    ['+92 300 1234567', '+923001234567'],
    ['+92-300-1234567', '+923001234567'],
    ['00923001234567', '+923001234567'],
    ['3001234567', '+923001234567'],
    ['+971 50 123 4567', '+971501234567'],
  ]
  for (const [input, want] of good) {
    const got = normalizePhone(input)
    check(`"${input}" → ${want}`, got.ok && got.value === want, got)
  }
  for (const input of ['', 'abc', '0300', '042 35761234', '0300 12345678', '+'.padEnd(40, '9')]) {
    check(`refuses "${input.slice(0, 20)}"`, !normalizePhone(input).ok)
  }
  check('an @ means email', looksLikeEmail('a@b.pk') && !looksLikeEmail('0300 1234567'))
}

// ─── ID tokens ──────────────────────────────────────────

const b64 = (value: unknown) => Buffer.from(typeof value === 'string' ? value : JSON.stringify(value)).toString('base64url')

function makeSigner() {
  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 })
  const jwk = { ...(publicKey.export({ format: 'jwk' }) as Jwk), kid: 'test-key', alg: 'RS256' }
  const sign = (header: Record<string, unknown>, payload: Record<string, unknown>) => {
    const input = `${b64(header)}.${b64(payload)}`
    const signature = createSign('RSA-SHA256').update(input).sign(privateKey).toString('base64url')
    return `${input}.${signature}`
  }
  return { jwk, sign }
}

async function tokenTests() {
  const { verifyIdToken } = await lib()
  console.log('\nID tokens')
  const { jwk, sign } = makeSigner()
  const other = makeSigner()
  const lookupKey = async (kid: string) => (kid === jwk.kid ? jwk : null)
  const now = Math.floor(Date.now() / 1000)
  const claims = { iss: 'https://accounts.google.com', aud: 'client-123', sub: 'google-user-1', exp: now + 600, iat: now, nonce: 'n-1', email: 'a@b.pk', email_verified: true }
  const expect = { issuers: ['https://accounts.google.com', 'accounts.google.com'], audience: 'client-123', nonce: 'n-1', lookupKey }
  const header = { alg: 'RS256', kid: 'test-key' }

  const good = await verifyIdToken(sign(header, claims), expect)
  check('a valid token is accepted', good.ok && good.claims.sub === 'google-user-1', good)

  const cases: [string, string, string][] = [
    ['wrong audience', sign(header, { ...claims, aud: 'someone-else' }), 'audience'],
    ['wrong issuer', sign(header, { ...claims, iss: 'https://evil.example' }), 'issuer'],
    ['expired', sign(header, { ...claims, exp: now - 3600 }), 'expired'],
    ['issued in the future', sign(header, { ...claims, iat: now + 3600 }), 'expired'],
    ['wrong nonce', sign(header, { ...claims, nonce: 'other' }), 'nonce'],
    ['signed by another key', other.sign(header, claims), 'signature'],
    ['unknown key id', sign({ ...header, kid: 'nope' }, claims), 'unknown-key'],
    ['alg none', `${b64({ alg: 'none', kid: 'test-key' })}.${b64(claims)}.`, 'algorithm'],
    ['HS256 (key confusion)', `${b64({ alg: 'HS256', kid: 'test-key' })}.${b64(claims)}.xx`, 'algorithm'],
    ['not a JWT', 'abc.def', 'malformed'],
  ]
  for (const [name, token, reason] of cases) {
    const result = await verifyIdToken(token, expect)
    check(`refuses: ${name}`, !result.ok && result.reason === reason, result)
  }

  // A payload edited after signing.
  const [h, , s] = sign(header, claims).split('.')
  const edited = await verifyIdToken(`${h}.${b64({ ...claims, sub: 'admin' })}.${s}`, expect)
  check('refuses: payload edited after signing', !edited.ok && edited.reason === 'signature', edited)

  // Apple's audience is an array sometimes; Apple's email_verified is a string.
  const apple = await verifyIdToken(sign(header, { ...claims, iss: 'https://appleid.apple.com', aud: ['client-123'], email_verified: 'true' }), {
    ...expect,
    issuers: ['https://appleid.apple.com'],
  })
  check('accepts an array audience', apple.ok, apple)
}

async function es256Tests() {
  const { signEs256 } = await lib()
  console.log('\nApple client secret (ES256)')
  const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' })
  const pem = privateKey.export({ format: 'pem', type: 'pkcs8' }).toString()
  for (const [label, key] of [['PEM', pem], ['PEM with \\n escapes', pem.replace(/\n/g, '\\n')]] as const) {
    const token = signEs256({ kid: 'KEY123' }, { iss: 'TEAM', sub: 'pk.plug.web', aud: 'https://appleid.apple.com' }, key)
    const [h, p, s] = token.split('.') as [string, string, string]
    const header = JSON.parse(Buffer.from(h, 'base64url').toString())
    const ok = cryptoVerify('sha256', Buffer.from(`${h}.${p}`), { key: publicKey, dsaEncoding: 'ieee-p1363' }, Buffer.from(s, 'base64url'))
    check(`${label}: header is ES256 with kid, signature verifies`, header.alg === 'ES256' && header.kid === 'KEY123' && ok)
    check(`${label}: signature is 64 raw bytes (JOSE form, not DER)`, Buffer.from(s, 'base64url').length === 64)
  }
}

async function stateTests() {
  const { openState, sameState, sealState } = await lib()
  console.log('\nState cookie')
  const value = { provider: 'google' as const, state: 's1', nonce: 'n1', verifier: 'v1', redirect: '/map', linkUserId: null, expiresAt: Date.now() + 60_000 }
  const sealed = sealState(value)
  check('seals with SESSION_SECRET', !!sealed)
  if (!sealed) return
  check('opens what it sealed', openState(sealed)?.state === 's1')
  const [payload, signature] = sealed.split('.')
  const forged = Buffer.from(JSON.stringify({ ...value, linkUserId: 'victim' })).toString('base64url')
  check('refuses an edited payload', openState(`${forged}.${signature}`) === null)
  check('refuses a missing signature', openState(payload) === null)
  check('refuses an expired one', openState(sealState({ ...value, expiresAt: Date.now() - 1 }) ?? '') === null)
  check('sameState compares exactly', sameState('abc', 'abc') && !sameState('abc', 'abd') && !sameState('', ''))
  check('withParam keeps the hash', withParam('/app-prototype/#home', 'auth_error', 'x') === '/app-prototype/?auth_error=x#home')
  check('withParam refuses another origin', withParam('//evil.example/x', 'a', 'b') === '/?a=b')
}

// ─── Database: account linking ──────────────────────────

async function databaseTests() {
  console.log('\nDatabase (account linking)')
  const { prisma } = await import('../src/lib/db/client')
  const { completeProviderSignIn, unlinkProvider } = await import('../src/lib/db/oauth-signin')
  const { hashPassword } = await import('../src/lib/passwords')

  const tag = randomUUID().slice(0, 8)
  const emails = { existing: `verify-auth-${tag}-a@example.invalid`, unverified: `verify-auth-${tag}-b@example.invalid`, fresh: `verify-auth-${tag}-c@example.invalid` }
  const createdUsers: string[] = []

  try {
    // ── Linking ──
    const verifiedId = randomUUID()
    const unverifiedId = randomUUID()
    createdUsers.push(verifiedId, unverifiedId)
    await prisma.user.create({ data: { id: verifiedId, email: emails.existing, name: 'Verified', passwordHash: await hashPassword('password-1'), emailVerifiedAt: new Date() } })
    await prisma.user.create({ data: { id: unverifiedId, email: emails.unverified, name: 'Squatter', passwordHash: await hashPassword('attacker-pw') } })

    const google = (sub: string, email: string, verified = true) => ({ provider: 'google' as const, subject: `${tag}-${sub}`, email, emailVerified: verified, name: 'Test Person' })

    const r1 = await completeProviderSignIn(google('g1', emails.existing), { linkUserId: null, source: 'web' })
    check('a verified Google email signs into the existing account', r1.ok && r1.userId === verifiedId && r1.linked, r1)
    const r1b = await completeProviderSignIn(google('g1', emails.existing), { linkUserId: null, source: 'web' })
    check('next time it is found by the Google subject', r1b.ok && r1b.userId === verifiedId && !r1b.linked, r1b)

    const r2 = await completeProviderSignIn(google('g2', emails.unverified), { linkUserId: null, source: 'web' })
    const squatted = await prisma.user.findUnique({ where: { id: unverifiedId } })
    check('pre-hijack: the unverified account is taken over by the real owner', r2.ok && r2.userId === unverifiedId, r2)
    check('pre-hijack: its password is cleared and it is now verified', squatted?.passwordHash === null && !!squatted?.emailVerifiedAt)

    const r3 = await completeProviderSignIn(google('g3', emails.existing, false), { linkUserId: null, source: 'web' })
    check('an unverified provider email never links or creates', !r3.ok && r3.reason === 'no-email', r3)

    const r4 = await completeProviderSignIn(google('g4', emails.fresh), { linkUserId: null, source: 'app' })
    if (r4.ok) createdUsers.push(r4.userId)
    const fresh = r4.ok ? await prisma.user.findUnique({ where: { id: r4.userId } }) : null
    check('a new person gets a new, verified, passwordless account', r4.ok && r4.created && !!fresh?.emailVerifiedAt && fresh.passwordHash === null && fresh.signupSource === 'app', r4)

    const r5 = await completeProviderSignIn(google('g1', emails.existing), { linkUserId: r4.ok ? r4.userId : 'x', source: 'web' })
    check('a Google account linked elsewhere cannot be linked again', !r5.ok && r5.reason === 'in-use', r5)

    if (r4.ok) {
      const last = await unlinkProvider(r4.userId, 'google')
      check('the only way into an account cannot be removed', !last.ok, last)
    }

    // ── Operator accounts are never joined by email ──
    const adminId = randomUUID()
    createdUsers.push(adminId)
    const adminEmail = `verify-auth-${tag}-admin@example.invalid`
    await prisma.user.create({ data: { id: adminId, email: adminEmail, name: 'Operator', passwordHash: 'x', emailVerifiedAt: new Date(), isAdmin: true } })
    const r6 = await completeProviderSignIn(google('g6', adminEmail), { linkUserId: null, source: 'web' })
    check('a verified Google email does not join an operator account', !r6.ok && r6.reason === 'link-required', r6)
    const r7 = await completeProviderSignIn(google('g6', adminEmail), { linkUserId: adminId, source: 'web' })
    check('an operator can still connect Google from Settings', r7.ok && r7.userId === adminId && r7.linked, r7)

    // ── Native sign-in nonces: issued here, spent once ──
    console.log('\nDatabase (native nonces)')
    const { issueNativeNonce, isIssuedNativeNonce, spendNativeNonce } = await import('../src/lib/db/native-nonce')
    const nonce = issueNativeNonce()
    check('the server issues a nonce', typeof nonce === 'string' && isIssuedNativeNonce(nonce))
    check('a made-up nonce is refused', !isIssuedNativeNonce('made-up-nonce-1234567890'))
    if (nonce) {
      const [rnd, exp] = nonce.split('.')
      check('an edited nonce is refused', !isIssuedNativeNonce(`${rnd}.${Number(exp) + 1}.${nonce.split('.')[2]}`))
      check('a nonce is spent once', await spendNativeNonce(nonce))
      check('a replayed nonce is refused', !(await spendNativeNonce(nonce)))
      await prisma.rateLimit.deleteMany({ where: { key: { startsWith: 'native-nonce:' } } })
    }

    // ── Phone numbers confirmed on WhatsApp ──
    // The WhatsApp send itself needs Meta credentials; these exercise the code
    // and the claim rules, issuing codes directly as sendPhoneCode does.
    console.log('\nDatabase (phone confirmation)')
    const { createCode } = await import('../src/lib/db/email-verification')
    const { confirmPhone, phoneTakenByOther } = await import('../src/lib/db/phone-verification')
    const digits = String(Math.floor(Math.random() * 1e7)).padStart(7, '0')
    const number = `+92300${digits}`
    const other = `+92301${digits}`
    const ownerId = randomUUID()
    const rivalId = randomUUID()
    createdUsers.push(ownerId, rivalId)
    await prisma.user.create({ data: { id: ownerId, email: `verify-auth-${tag}-p1@example.invalid`, name: 'Owner', passwordHash: 'x', pendingPhone: number } })
    await prisma.user.create({ data: { id: rivalId, email: `verify-auth-${tag}-p2@example.invalid`, name: 'Rival', passwordHash: 'x', pendingPhone: number } })
    check('a pending number blocks nobody', !(await phoneTakenByOther(number, null)))

    const stale = await createCode('phone-code', ownerId, { bind: number, force: true })
    await prisma.user.update({ where: { id: ownerId }, data: { pendingPhone: other } })
    const swapped = stale.ok ? await confirmPhone(ownerId, stale.code) : null
    check('a code sent to one number cannot confirm another', !!swapped && !swapped.ok, swapped)
    await prisma.user.update({ where: { id: ownerId }, data: { pendingPhone: number } })

    const wrongCode = await createCode('phone-code', ownerId, { bind: number, force: true })
    const guess = wrongCode.ok ? String((Number(wrongCode.code) + 1) % 1_000_000).padStart(6, '0') : '000000'
    const wrong = await confirmPhone(ownerId, guess)
    check('a wrong code is refused and counted', !wrong.ok && wrong.reason === 'wrong', wrong)

    const good = wrongCode.ok ? await confirmPhone(ownerId, wrongCode.code) : null
    const owner = await prisma.user.findUnique({ where: { id: ownerId } })
    check('the right code makes the number the account\'s phone', !!good?.ok && owner?.phone === number && owner.pendingPhone === null && !!owner.phoneVerifiedAt, good)
    const reused = wrongCode.ok ? await confirmPhone(ownerId, wrongCode.code) : null
    check('a code works once', !!reused && !reused.ok, reused)
    check('a confirmed number is taken for everyone else', await phoneTakenByOther(number, rivalId))

    const rivalCode = await createCode('phone-code', rivalId, { bind: number, force: true })
    const late = rivalCode.ok ? await confirmPhone(rivalId, rivalCode.code) : null
    check('a second account cannot confirm a number already confirmed', !!late && !late.ok && late.reason === 'in-use', late)

  } finally {
    await prisma.authIdentity.deleteMany({ where: { subject: { startsWith: tag } } })
    await prisma.user.deleteMany({ where: { id: { in: createdUsers } } })
    await prisma.rateLimit.deleteMany({ where: { key: { contains: tag } } })
    await prisma.$disconnect()
  }
}

// ─── Native sign-in needs a nonce ───────────────────────

async function nativeNonceTests() {
  console.log('\nNative sign-in')
  const { verifyNativeIdToken } = await import('../src/lib/oauth/providers')
  const missing = await verifyNativeIdToken('google', { idToken: 'a.b.c', rawNonce: null })
  check('an ID token without a nonce is refused', !missing.ok && missing.reason === 'nonce', missing)
  const short = await verifyNativeIdToken('apple', { idToken: 'a.b.c', rawNonce: 'short' })
  check('a short nonce is refused', !short.ok && short.reason === 'nonce', short)
}

async function main() {
  phoneTests()
  await nativeNonceTests()
  await tokenTests()
  await es256Tests()
  await stateTests()
  if (process.env.DATABASE_URL) await databaseTests()
  else console.log('\nDatabase tests skipped: DATABASE_URL is not set.')
  console.log(`\n${passes} passed, ${failures} failed`)
  process.exit(failures ? 1 : 0)
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
