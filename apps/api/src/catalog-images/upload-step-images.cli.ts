import { parseStepImageUploadArguments } from '../catalog/import-arguments.js'
import { validateR2StorageEnv } from '../config/env.js'
import { loadEnvFiles } from '../config/load-env-files.js'
import { createR2Storage } from './r2-storage.js'
import {
  checkPublicObjects,
  findMissingDishFolders,
  indexWebpFiles,
  uploadStepImages,
  type HeadRequest,
  type PublicObject,
} from './step-image-upload.js'
import { stepImageManifest, stepImageObjectKeyOf } from './step-images.js'

const LISTED_AT_MOST = 20

const PUBLIC_CHECK_TIMEOUT_MS = 10_000

function write(line: string) {
  process.stdout.write(`${line}\n`)
}

function writeList(label: string, items: readonly string[]) {
  write(`${label}: ${items.length}`)
  for (const item of items.slice(0, LISTED_AT_MOST)) write(`  ${item}`)
}

const head: HeadRequest = async (url) => {
  const response = await fetch(url, {
    method: 'HEAD',
    signal: AbortSignal.timeout(PUBLIC_CHECK_TIMEOUT_MS),
  })
  const contentLength = response.headers.get('content-length')
  return {
    status: response.status,
    contentType: response.headers.get('content-type'),
    contentLength: contentLength === null ? null : Number(contentLength),
  }
}

function dishVersions() {
  const versions = new Map<string, { recipe: string; version: number }>()
  for (const step of stepImageManifest.steps) {
    if (step.kind !== 'RECIPE_DISH') continue
    versions.set(`${step.recipe}@${step.version}`, {
      recipe: step.recipe,
      version: step.version,
    })
  }
  return [...versions.values()]
}

async function reportPublicAddresses(
  baseUrl: string | undefined,
  objects: readonly PublicObject[],
) {
  if (!baseUrl) {
    write('public addresses not checked: CATALOG_IMAGE_BASE_URL is not set')
    return false
  }
  const failures = await checkPublicObjects(baseUrl, objects, head)
  writeList(
    'public address failures',
    failures.map(({ objectKey, message }) => `${objectKey}: ${message}`),
  )
  return failures.length === 0
}

async function main() {
  loadEnvFiles()
  const { sourceDirectory, isCheck, confirmBucket } =
    parseStepImageUploadArguments(process.argv.slice(2))
  const env = validateR2StorageEnv(process.env)
  if (env.R2_BUCKET !== confirmBucket) {
    throw new Error(
      'The confirmed bucket does not match the configuration; nothing was uploaded',
    )
  }
  const storage = createR2Storage(env)
  const { images } = stepImageManifest
  const { uploaded, alreadyStored, missingFiles, conflicts } =
    await uploadStepImages(storage, images, indexWebpFiles(sourceDirectory), {
      isCheck,
    })
  write(`bucket ${env.R2_BUCKET}: checked ${images.length} step images`)
  write(`${isCheck ? 'would upload' : 'uploaded'}: ${uploaded.length}`)
  write(`already stored: ${alreadyStored.length}`)
  writeList('no local file for a missing object', missingFiles)
  writeList(
    'conflicts',
    conflicts.map(({ objectKey, message }) => `${objectKey}: ${message}`),
  )
  const dishes = dishVersions()
  const missingDishes = await findMissingDishFolders(storage, dishes)
  write(
    `recipe dish pictures in the bucket: ${dishes.length - missingDishes.length} of ${dishes.length}`,
  )
  writeList('recipe versions without a dish picture', missingDishes)
  const reachable = new Set(
    isCheck ? alreadyStored : [...alreadyStored, ...uploaded],
  )
  const publicObjects = images
    .map((image) => ({
      objectKey: stepImageObjectKeyOf(image),
      byteSize: image.byteSize,
    }))
    .filter(({ objectKey }) => reachable.has(objectKey))
  const publicAddressesWork = await reportPublicAddresses(
    env.CATALOG_IMAGE_BASE_URL,
    publicObjects,
  )
  if (
    conflicts.length > 0 ||
    missingFiles.length > 0 ||
    missingDishes.length > 0 ||
    !publicAddressesWork
  ) {
    write('problems found, see above')
    process.exitCode = 1
  }
}

main().catch((error: unknown) => {
  process.stderr.write(
    `${error instanceof Error ? error.message : 'Upload failed'}\n`,
  )
  process.exitCode = 1
})
