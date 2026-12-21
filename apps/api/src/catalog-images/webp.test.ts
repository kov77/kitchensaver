import { describe, expect, it } from 'vitest'

import { webpSize } from './webp.js'

function header(chunk: string, body: number[]) {
  const bytes = Buffer.alloc(40)
  bytes.write('RIFF', 0, 'latin1')
  bytes.writeUInt32LE(32, 4)
  bytes.write('WEBP', 8, 'latin1')
  bytes.write(chunk, 12, 'latin1')
  body.forEach((value, index) => {
    bytes[16 + index] = value
  })
  return bytes
}

describe('webpSize', () => {
  it('reads a lossy image', () => {
    const bytes = header('VP8 ', [0, 0, 0, 0, 0, 0, 0, 0x9d, 0x01, 0x2a])
    bytes.writeUInt16LE(288, 26)
    bytes.writeUInt16LE(144, 28)

    expect(webpSize(bytes)).toEqual({ width: 288, height: 144 })
  })

  it('reads a lossless image', () => {
    const bytes = header('VP8L', [])
    bytes[20] = 0x2f
    bytes.writeUInt32LE(287 | (143 << 14), 21)

    expect(webpSize(bytes)).toEqual({ width: 288, height: 144 })
  })

  it('reads an extended image', () => {
    const bytes = header('VP8X', [])
    bytes.writeUIntLE(799, 24, 3)
    bytes.writeUIntLE(599, 27, 3)

    expect(webpSize(bytes)).toEqual({ width: 800, height: 600 })
  })

  it('refuses a file that is not a WebP image', () => {
    const png = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex')

    expect(webpSize(png)).toBeNull()
    expect(webpSize(header('VP8 ', []))).toBeNull()
  })
})
