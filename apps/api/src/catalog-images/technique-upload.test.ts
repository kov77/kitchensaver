import { createHash } from 'node:crypto'
import { mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { describe, expect, it, onTestFinished } from 'vitest'

import {
  techniqueObjectKeyOf,
  type TechniqueImage,
} from './technique-images.js'
import {
  loadTechniqueFiles,
  uploadTechniqueImages,
} from './technique-upload.js'
import type { ImageStorage, StoredObject } from './types.js'

const WIDTH = 480

const HEIGHT = 360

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

function techniqueOf(key: string, bytes: Buffer): TechniqueImage {
  return {
    key,
    sha256: createHash('sha256').update(bytes).digest('hex'),
    width: WIDTH,
    height: HEIGHT,
    byteSize: bytes.length,
  }
}

function sourceFolder(files: Record<string, Buffer>) {
  const directory = mkdtempSync(join(tmpdir(), 'techniques-'))
  onTestFinished(() => rmSync(directory, { recursive: true, force: true }))
  for (const [name, bytes] of Object.entries(files)) {
    writeFileSync(join(directory, name), bytes)
  }
  return directory
}

function fakeStorage(initial: Record<string, string> = {}) {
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
  }
  return { storage, puts }
}

function objectOf(technique: TechniqueImage, bytes: Buffer): StoredObject {
  return {
    objectKey: techniqueObjectKeyOf(technique),
    bytes,
    sha256: technique.sha256,
  }
}

describe('loadTechniqueFiles', () => {
  it('finds each picture by its checksum, whatever the file is called', () => {
    const onion = webpBytes(1)
    const garlic = webpBytes(2)
    const directory = sourceFolder({
      'A1-onion-dice.webp': onion,
      'A3-garlic-mince.webp': garlic,
      'notes.txt': Buffer.from('ignored'),
    })
    const onionTechnique = techniqueOf('onion-dice', onion)
    const garlicTechnique = techniqueOf('garlic-mince', garlic)

    expect(
      loadTechniqueFiles(directory, [onionTechnique, garlicTechnique]),
    ).toEqual([
      objectOf(onionTechnique, onion),
      objectOf(garlicTechnique, garlic),
    ])
  })

  it('stops before uploading when a picture has no file', () => {
    const directory = sourceFolder({ 'A1-onion-dice.webp': webpBytes(1) })

    expect(() =>
      loadTechniqueFiles(directory, [
        techniqueOf('garlic-mince', webpBytes(2)),
      ]),
    ).toThrow('No file with the checksum of technique garlic-mince')
  })

  it('refuses a file that is not the expected WebP picture', () => {
    const notWebp = Buffer.from('not a picture at all')
    const directory = sourceFolder({ 'A1-onion-dice.webp': notWebp })

    expect(() =>
      loadTechniqueFiles(directory, [techniqueOf('onion-dice', notWebp)]),
    ).toThrow('The file of technique onion-dice is not the expected WebP')
  })

  it('does not follow a link out of the source folder', () => {
    const onion = webpBytes(1)
    const outside = sourceFolder({ 'onion.webp': onion })
    const directory = sourceFolder({})
    symlinkSync(join(outside, 'onion.webp'), join(directory, 'onion.webp'))

    expect(() =>
      loadTechniqueFiles(directory, [techniqueOf('onion-dice', onion)]),
    ).toThrow(/No file/)
  })
})

describe('uploadTechniqueImages', () => {
  const onion = webpBytes(1)
  const garlic = webpBytes(2)
  const onionObject = objectOf(techniqueOf('onion-dice', onion), onion)
  const garlicObject = objectOf(techniqueOf('garlic-mince', garlic), garlic)

  it('reports in a check what it would upload and writes nothing', async () => {
    const { storage, puts } = fakeStorage()

    const report = await uploadTechniqueImages(storage, [onionObject], {
      isCheck: true,
    })

    expect(report).toEqual({
      uploaded: [onionObject.objectKey],
      alreadyStored: [],
      conflicts: [],
    })
    expect(puts).toEqual([])
  })

  it('uploads each picture once and skips it on the next run', async () => {
    const { storage, puts } = fakeStorage()

    await uploadTechniqueImages(storage, [onionObject, garlicObject], {
      isCheck: false,
    })
    const second = await uploadTechniqueImages(
      storage,
      [onionObject, garlicObject],
      { isCheck: false },
    )

    expect(puts).toEqual([onionObject.objectKey, garlicObject.objectKey])
    expect(second).toEqual({
      uploaded: [],
      alreadyStored: [onionObject.objectKey, garlicObject.objectKey],
      conflicts: [],
    })
  })

  it('uploads nothing at all when one key holds a different object', async () => {
    const { storage, puts } = fakeStorage({
      [garlicObject.objectKey]: 'f'.repeat(64),
    })

    const report = await uploadTechniqueImages(
      storage,
      [onionObject, garlicObject],
      { isCheck: false },
    )

    expect(report.conflicts).toEqual([
      {
        objectKey: garlicObject.objectKey,
        message: 'the bucket holds a different object under this key',
      },
    ])
    expect(report.uploaded).toEqual([])
    expect(puts).toEqual([])
  })

  it('fails when another upload stores different content first', async () => {
    const answers = [null, 'f'.repeat(64)]
    const storage: ImageStorage = {
      findSha256: async () => answers.shift() ?? null,
      put: async () => 'exists',
    }

    await expect(
      uploadTechniqueImages(storage, [onionObject], { isCheck: false }),
    ).rejects.toThrow('appeared in the bucket with different content')
  })
})
