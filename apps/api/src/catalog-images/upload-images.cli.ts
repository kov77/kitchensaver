import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { PrismaPg } from '@prisma/adapter-pg'

import {
  databaseNameOf,
  hostOf,
  parseImageUploadArguments,
} from '../catalog/import-arguments.js'
import { validateR2UploadEnv } from '../config/env.js'
import { PrismaClient } from '../generated/prisma/client.js'
import {
  imageManifestSchema,
  loadImageCandidates,
  uploadImages,
} from './catalog-images.js'
import { createR2Storage } from './r2-storage.js'
import { loadEnvFiles } from '../config/load-env-files.js'

function write(line: string) {
  process.stdout.write(`${line}\n`)
}

async function main() {
  loadEnvFiles()
  const {
    releaseDirectory,
    isCheck,
    confirmDatabase,
    confirmHost,
    confirmBucket,
  } = parseImageUploadArguments(process.argv.slice(2))
  const env = validateR2UploadEnv(process.env)
  const databaseName = databaseNameOf(env.DATABASE_URL)
  const host = hostOf(env.DATABASE_URL)
  if (
    databaseName !== confirmDatabase ||
    host !== confirmHost ||
    env.R2_BUCKET !== confirmBucket
  ) {
    throw new Error(
      'The confirmed database, host or bucket does not match the configuration; nothing was uploaded',
    )
  }
  const manifest = imageManifestSchema.parse(
    JSON.parse(
      readFileSync(join(releaseDirectory, 'release-manifest.json'), 'utf8'),
    ),
  )
  const candidates = loadImageCandidates(releaseDirectory, manifest)
  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString: env.DATABASE_URL }),
  })
  try {
    const { uploaded, recorded, alreadyStored, missingOwner, conflicts } =
      await uploadImages(prisma, createR2Storage(env), candidates, { isCheck })
    write(
      `bucket ${env.R2_BUCKET}, database ${databaseName} on ${host}: checked ${candidates.length} images`,
    )
    write(`${isCheck ? 'would upload' : 'uploaded'}: ${uploaded.length}`)
    write(
      `${isCheck ? 'would record' : 'recorded'} without uploading, already in the bucket: ${recorded.length}`,
    )
    write(`already stored and recorded: ${alreadyStored.length}`)
    write(`no recipe version or food revision yet: ${missingOwner.length}`)
    for (const owner of missingOwner) write(`  ${owner}`)
    write(`conflicts: ${conflicts.length}`)
    for (const { objectKey, message } of conflicts) {
      write(`  ${objectKey}: ${message}`)
    }
    if (conflicts.length > 0) process.exitCode = 1
  } finally {
    await prisma.$disconnect()
  }
}

main().catch((error: unknown) => {
  process.stderr.write(
    `${error instanceof Error ? error.message : 'Upload failed'}\n`,
  )
  process.exitCode = 1
})
