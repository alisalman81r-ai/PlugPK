// scripts/remove-sample-services.ts
//
// Removes the sample businesses the original seed invented for the services
// directory.
//
//   npx tsx scripts/remove-sample-services.ts            apply
//   npx tsx scripts/remove-sample-services.ts --dry-run  list them only
//
// A row is treated as invented only on evidence in the row itself: an email or
// website on a `.example` domain, which is reserved for documentation and can
// belong to no real business. Nothing is removed by name, and a real listing
// that merely shares a name is untouched.

import { PrismaClient } from '@prisma/client'

const EXAMPLE_DOMAIN = /(^|[@./])[a-z0-9-]+\.example(\.[a-z]+)?(\/|$)/i

async function main() {
  const dryRun = process.argv.includes('--dry-run')
  const prisma = new PrismaClient()
  const rows = await prisma.eVService.findMany({ select: { id: true, name: true, email: true, website: true } })
  const sample = rows.filter((row) => EXAMPLE_DOMAIN.test(row.email ?? '') || EXAMPLE_DOMAIN.test(row.website ?? ''))

  for (const row of sample) console.log(`  ${row.id}  ${row.name}  (${row.email ?? row.website})`)
  if (dryRun || sample.length === 0) {
    console.log(`${sample.length} sample service(s)${dryRun ? ', dry run: nothing removed' : ''}.`)
  } else {
    const result = await prisma.eVService.deleteMany({ where: { id: { in: sample.map((row) => row.id) } } })
    console.log(`Removed ${result.count} sample service(s).`)
  }
  await prisma.$disconnect()
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
