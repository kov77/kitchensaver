import { createHash } from 'node:crypto'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'

import { storeObject } from './catalog-images.js'
import { MAX_IMAGE_BYTES } from './constants.js'
import {
  techniqueObjectKeyOf,
  type TechniqueImage,
} from './technique-images.js'
import type {
  ImageStorage,
  StoredObject,
  TechniqueUploadReport,
} from './types.js'
import { webpSize } from './webp.js'

const WEBP_EXTENSION = '.webp'

function sha256Of(bytes: Buffer) {
  return createHash('sha256').update(bytes).digest('hex')
}

function readFilesByHash(directory: string) {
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

export function loadTechniqueFiles(
  directory: string,
  techniques: readonly TechniqueImage[],
): StoredObject[] {
  const files = readFilesByHash(directory)
  return techniques.map((technique) => {
    const { key, sha256, width, height, byteSize } = technique
    const bytes = files.get(sha256)
    if (!bytes) throw new Error(`No file with the checksum of technique ${key}`)
    const size = webpSize(bytes)
    if (
      bytes.length !== byteSize ||
      size?.width !== width ||
      size.height !== height
    ) {
      throw new Error(`The file of technique ${key} is not the expected WebP`)
    }
    return { objectKey: techniqueObjectKeyOf(technique), bytes, sha256 }
  })
}

export async function uploadTechniqueImages(
  storage: ImageStorage,
  objects: readonly StoredObject[],
  { isCheck }: { isCheck: boolean },
): Promise<TechniqueUploadReport> {
  const report: TechniqueUploadReport = {
    uploaded: [],
    alreadyStored: [],
    conflicts: [],
  }
  const missing: StoredObject[] = []
  for (const object of objects) {
    const storedSha256 = await storage.findSha256(object.objectKey)
    if (storedSha256 === object.sha256) {
      report.alreadyStored.push(object.objectKey)
      continue
    }
    if (storedSha256 !== null) {
      report.conflicts.push({
        objectKey: object.objectKey,
        message: 'the bucket holds a different object under this key',
      })
      continue
    }
    missing.push(object)
  }
  if (report.conflicts.length > 0) return report
  for (const object of missing) {
    if (!isCheck) await storeObject(storage, object)
    report.uploaded.push(object.objectKey)
  }
  return report
}
