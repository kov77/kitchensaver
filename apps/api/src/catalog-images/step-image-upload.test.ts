import { createHash } from 'node:crypto'
import { mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { describe, expect, it, onTestFinished } from 'vitest'

import {
  checkPublicObjects,
  findMissingDishFolders,
  indexWebpFiles,
  uploadStepImages,
  type HeadRequest,
} from './step-image-upload.js'
import { stepImageObjectKeyOf, type StepImage } from './step-images.js'
import type { ImageStorage } from './types.js'

const WIDTH = 480

const HEIGHT = 360

const BASE_URL = 'https://images.example.test'

function webpBytes(seed: number) {
  const bytes = Buffer.alloc(64, seed)
  bytes.write('RIFF', 0, 'latin1')
  bytes.writeUInt32LE(56, 4)
  bytes.write('WEBP', 8, 'latin1')
  bytes.write('VP8 ', 12, 'latin1')
  bytes[23] = 0x9d
  bytes[24] = 0x01
  bytes[25] = 0x2a
  bytes.writeUInt16LE(WIDTH, 26)
  bytes.writeUInt16LE(HEIGHT, 28)
  return bytes
}

function sha256Of(bytes: Buffer) {
  return createHash('sha256').update(bytes).digest('hex')
}

function imageOf(key: string, bytes: Buffer): StepImage {
  return {
    key,
    sha256: sha256Of(bytes),
    width: WIDTH,
    height: HEIGHT,
    byteSize: bytes.length,
  }
}

function sourceFolder(files: Record<string, Buffer>) {
  const directory = mkdtempSync(join(tmpdir(), 'step-images-'))
  onTestFinished(() => rmSync(directory, { recursive: true, force: true }))
  for (const [name, bytes] of Object.entries(files)) {
    writeFileSync(join(directory, name), bytes)
  }
  return directory
}

function fakeStorage(
  initial: Record<string, string> = {},
  folders: readonly string[] = [],
) {
  const objects = new Map(Object.entries(initial))
  const puts: string[] = []
  const storage: ImageStorage = {
    findSha256: async (objectKey) => objects.get(objectKey) ?? null,
    put: async ({ objectKey, sha256 }) => {
      if (objects.has(objectKey)) return 'exists'
      puts.push(objectKey)
      objects.set(objectKey, sha256)
      return 'stored'
    },
    hasObjectsUnder: async (prefix) => folders.includes(prefix),
  }
  return { storage, puts }
}

const onion = webpBytes(1)
const garlic = webpBytes(2)
const onionImage = imageOf('onion-dice', onion)
const garlicImage = imageOf('stage-soup-s3', garlic)
const files = new Map([
  [onionImage.sha256, onion],
  [garlicImage.sha256, garlic],
])

describe('indexWebpFiles', () => {
  it('finds each picture by its checksum, whatever the file is called', () => {
    const directory = sourceFolder({
      'A1-onion-dice.webp': onion,
      'stage-soup-s3.webp': garlic,
      'notes.txt': Buffer.from('ignored'),
    })

    expect(indexWebpFiles(directory)).toEqual(files)
  })

  it('does not follow a link out of the source folder', () => {
    const outside = sourceFolder({ 'onion.webp': onion })
    const directory = sourceFolder({})
    symlinkSync(join(outside, 'onion.webp'), join(directory, 'onion.webp'))

    expect(indexWebpFiles(directory).size).toBe(0)
  })
})

describe('uploadStepImages', () => {
  it('reports in a check what it would upload and writes nothing', async () => {
    const { storage, puts } = fakeStorage()

    const report = await uploadStepImages(storage, [onionImage], files, {
      isCheck: true,
    })

    expect(report).toEqual({
      uploaded: [stepImageObjectKeyOf(onionImage)],
      alreadyStored: [],
      missingFiles: [],
      conflicts: [],
    })
    expect(puts).toEqual([])
  })

  it('uploads only the missing pictures and skips them on the next run', async () => {
    const { storage, puts } = fakeStorage({
      [stepImageObjectKeyOf(onionImage)]: onionImage.sha256,
    })

    await uploadStepImages(storage, [onionImage, garlicImage], files, {
      isCheck: false,
    })
    const second = await uploadStepImages(
      storage,
      [onionImage, garlicImage],
      files,
      { isCheck: false },
    )

    expect(puts).toEqual([stepImageObjectKeyOf(garlicImage)])
    expect(second.alreadyStored).toEqual([
      stepImageObjectKeyOf(onionImage),
      stepImageObjectKeyOf(garlicImage),
    ])
  })

  it('needs no local file for a picture the bucket already holds', async () => {
    const { storage } = fakeStorage({
      [stepImageObjectKeyOf(onionImage)]: onionImage.sha256,
    })

    const report = await uploadStepImages(storage, [onionImage], new Map(), {
      isCheck: false,
    })

    expect(report.missingFiles).toEqual([])
    expect(report.alreadyStored).toEqual([stepImageObjectKeyOf(onionImage)])
  })

  it('uploads nothing when a missing picture has no local file', async () => {
    const { storage, puts } = fakeStorage()

    const report = await uploadStepImages(
      storage,
      [onionImage, garlicImage],
      new Map([[onionImage.sha256, onion]]),
      { isCheck: false },
    )

    expect(report.missingFiles).toEqual(['stage-soup-s3'])
    expect(puts).toEqual([])
  })

  it('uploads nothing at all when one key holds a different object', async () => {
    const { storage, puts } = fakeStorage({
      [stepImageObjectKeyOf(garlicImage)]: 'f'.repeat(64),
    })

    const report = await uploadStepImages(
      storage,
      [onionImage, garlicImage],
      files,
      { isCheck: false },
    )

    expect(report.conflicts).toEqual([
      {
        objectKey: stepImageObjectKeyOf(garlicImage),
        message: 'the bucket holds a different object under this key',
      },
    ])
    expect(puts).toEqual([])
  })

  it('refuses a local file that is not the expected WebP picture', async () => {
    const { storage, puts } = fakeStorage()
    const notWebp = Buffer.from('not a picture at all')
    const image = imageOf('onion-dice', notWebp)

    const report = await uploadStepImages(
      storage,
      [image],
      new Map([[image.sha256, notWebp]]),
      { isCheck: false },
    )

    expect(report.conflicts).toEqual([
      {
        objectKey: stepImageObjectKeyOf(image),
        message: 'the local file is not the expected WebP picture',
      },
    ])
    expect(puts).toEqual([])
  })

  it('fails when another upload stores different content first', async () => {
    const answers = [null, 'f'.repeat(64)]
    const storage: ImageStorage = {
      findSha256: async () => answers.shift() ?? null,
      put: async () => 'exists',
      hasObjectsUnder: async () => true,
    }

    await expect(
      uploadStepImages(storage, [onionImage], files, { isCheck: false }),
    ).rejects.toThrow('appeared in the bucket with different content')
  })
})

describe('findMissingDishFolders', () => {
  it('names the recipe versions whose dish picture is not in the bucket', async () => {
    const { storage } = fakeStorage({}, ['catalog/v1/recipes/soup/2/'])

    expect(
      await findMissingDishFolders(storage, [
        { recipe: 'soup', version: 2 },
        { recipe: 'stew', version: 1 },
      ]),
    ).toEqual(['catalog/v1/recipes/stew/1/'])
  })
})

describe('checkPublicObjects', () => {
  const objects = [
    { objectKey: 'a/ok.webp', byteSize: 100 },
    { objectKey: 'a/missing.webp', byteSize: 100 },
    { objectKey: 'a/html.webp', byteSize: 100 },
    { objectKey: 'a/short.webp', byteSize: 100 },
    { objectKey: 'a/offline.webp', byteSize: 100 },
  ]
  const answers: Record<string, Awaited<ReturnType<HeadRequest>>> = {
    'a/ok.webp': { status: 200, contentType: 'image/webp', contentLength: 100 },
    'a/missing.webp': {
      status: 404,
      contentType: 'text/html',
      contentLength: 9,
    },
    'a/html.webp': {
      status: 200,
      contentType: 'text/html',
      contentLength: 100,
    },
    'a/short.webp': {
      status: 200,
      contentType: 'image/webp',
      contentLength: 40,
    },
  }
  const head: HeadRequest = async (url) => {
    const answer = answers[url.slice(BASE_URL.length + 1)]
    if (!answer) throw new Error('The operation was aborted due to timeout')
    return answer
  }

  it('accepts only the expected WebP with its size and reports every other answer', async () => {
    expect(await checkPublicObjects(BASE_URL, objects, head)).toEqual([
      { objectKey: 'a/missing.webp', message: 'answered 404' },
      { objectKey: 'a/html.webp', message: 'is served as text/html' },
      { objectKey: 'a/short.webp', message: 'has 40 bytes instead of 100' },
      {
        objectKey: 'a/offline.webp',
        message: 'The operation was aborted due to timeout',
      },
    ])
  })
})
