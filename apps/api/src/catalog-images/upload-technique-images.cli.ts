import { parseTechniqueUploadArguments } from '../catalog/import-arguments.js'
import { validateR2StorageEnv } from '../config/env.js'
import { loadEnvFiles } from '../config/load-env-files.js'
import { createR2Storage } from './r2-storage.js'
import { techniqueManifest } from './technique-images.js'
import {
  loadTechniqueFiles,
  uploadTechniqueImages,
} from './technique-upload.js'

function write(line: string) {
  process.stdout.write(`${line}\n`)
}

async function main() {
  loadEnvFiles()
  const { sourceDirectory, isCheck, confirmBucket } =
    parseTechniqueUploadArguments(process.argv.slice(2))
  const env = validateR2StorageEnv(process.env)
  if (env.R2_BUCKET !== confirmBucket) {
    throw new Error(
      'The confirmed bucket does not match the configuration; nothing was uploaded',
    )
  }
  const objects = loadTechniqueFiles(
    sourceDirectory,
    techniqueManifest.techniques,
  )
  const { uploaded, alreadyStored, conflicts } = await uploadTechniqueImages(
    createR2Storage(env),
    objects,
    { isCheck },
  )
  write(`bucket ${env.R2_BUCKET}: checked ${objects.length} technique images`)
  write(`${isCheck ? 'would upload' : 'uploaded'}: ${uploaded.length}`)
  write(`already stored: ${alreadyStored.length}`)
  write(`conflicts: ${conflicts.length}`)
  for (const { objectKey, message } of conflicts) {
    write(`  ${objectKey}: ${message}`)
  }
  if (conflicts.length > 0) {
    write('nothing was uploaded because of the conflicts')
    process.exitCode = 1
  }
}

main().catch((error: unknown) => {
  process.stderr.write(
    `${error instanceof Error ? error.message : 'Upload failed'}\n`,
  )
  process.exitCode = 1
})
