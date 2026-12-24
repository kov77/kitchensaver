import { createHash } from 'node:crypto'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'

import { storeObject } from './catalog-images.js'
import { IMAGE_CONTENT_TYPE, MAX_IMAGE_BYTES } from './constants.js'
import { stepImageObjectKeyOf, type StepImage } from './step-images.js'
import type {
  ImageStorage,
  ObjectConflict,
  StepImageUploadReport,
  StoredObject,
} from './types.js'
import { webpSize } from './webp.js'

const WEBP_EXTENSION = '.webp'

const PUBLIC_CHECK_BATCH = 8

const HTTP_OK = 200

export type HeadRequest = (url: string) => Promise<{
  status: number
  contentType: string | null
  contentLength: number | null
}>

export interface PublicObject {
  objectKey: string
  byteSize: number
}

function sha256Of(bytes: Buffer) {
  return createHash('sha256').update(bytes).digest('hex')
}

export function indexWebpFiles(directory: string) {
  const files = new Map<string, Buffer>()
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.endsWith(WEBP_EXTENSION)) continue
    const path = join(directory, entry.name)
    if (statSync(path).size > MAX_IMAGE_BYTES) continue
    const bytes = readFileSync(path)
    files.set(sha256Of(bytes), bytes)
  }
  return files
}

function isExpectedFile(bytes: Buffer, { width, height, byteSize }: StepImage) {
  const size = webpSize(bytes)
  return (
    bytes.length === byteSize && size?.width === width && size.height === height
  )
}

export async function uploadStepImages(
  storage: ImageStorage,
  images: readonly StepImage[],
  files: ReadonlyMap<string, Buffer>,
  { isCheck }: { isCheck: boolean },
): Promise<StepImageUploadReport> {
  const report: StepImageUploadReport = {
    uploaded: [],
    alreadyStored: [],
    missingFiles: [],
    conflicts: [],
  }
  const toUpload: StoredObject[] = []
  for (const image of images) {
    const objectKey = stepImageObjectKeyOf(image)
    const storedSha256 = await storage.findSha256(objectKey)
    if (storedSha256 === image.sha256) {
      report.alreadyStored.push(objectKey)
      continue
    }
    if (storedSha256 !== null) {
      report.conflicts.push({
        objectKey,
        message: 'the bucket holds a different object under this key',
      })
      continue
    }
    const bytes = files.get(image.sha256)
    if (!bytes) {
      report.missingFiles.push(image.key)
      continue
    }
    if (!isExpectedFile(bytes, image)) {
      report.conflicts.push({
        objectKey,
        message: 'the local file is not the expected WebP picture',
      })
      continue
    }
    toUpload.push({ objectKey, bytes, sha256: image.sha256 })
  }
  if (report.conflicts.length > 0 || report.missingFiles.length > 0) {
    return report
  }
  for (const object of toUpload) {
    if (!isCheck) await storeObject(storage, object)
    report.uploaded.push(object.objectKey)
  }
  return report
}

export async function findMissingDishFolders(
  storage: ImageStorage,
  recipeVersions: readonly { recipe: string; version: number }[],
) {
  const missing: string[] = []
  for (const { recipe, version } of recipeVersions) {
    const prefix = `catalog/v1/recipes/${recipe}/${version}/`
    if (!(await storage.hasObjectsUnder(prefix))) missing.push(prefix)
  }
  return missing
}

function publicFailureOf(
  { status, contentType, contentLength }: Awaited<ReturnType<HeadRequest>>,
  byteSize: number,
) {
  if (status !== HTTP_OK) return `answered ${status}`
  if (contentType !== IMAGE_CONTENT_TYPE) {
    return `is served as ${contentType ?? 'no content type'}`
  }
  if (contentLength !== byteSize) {
    return `has ${contentLength ?? 'no'} bytes instead of ${byteSize}`
  }
  return null
}

async function failureOf(
  baseUrl: string,
  { objectKey, byteSize }: PublicObject,
  head: HeadRequest,
) {
  try {
    return publicFailureOf(await head(`${baseUrl}/${objectKey}`), byteSize)
  } catch (error) {
    return error instanceof Error ? error.message : 'could not be reached'
  }
}

export async function checkPublicObjects(
  baseUrl: string,
  objects: readonly PublicObject[],
  head: HeadRequest,
): Promise<ObjectConflict[]> {
  const failures: ObjectConflict[] = []
  for (let start = 0; start < objects.length; start += PUBLIC_CHECK_BATCH) {
    const batch = objects.slice(start, start + PUBLIC_CHECK_BATCH)
    const answers = await Promise.all(
      batch.map(async (object) => ({
        objectKey: object.objectKey,
        message: await failureOf(baseUrl, object, head),
      })),
    )
    for (const { objectKey, message } of answers) {
      if (message) failures.push({ objectKey, message })
    }
  }
  return failures
}
