const RIFF = 'RIFF'
const WEBP = 'WEBP'
const VP8_SIGNATURE = [0x9d, 0x01, 0x2a]
const VP8L_SIGNATURE = 0x2f
const FOURTEEN_BITS = 0x3fff

export interface ImageSize {
  width: number
  height: number
}

function textAt(bytes: Buffer, start: number) {
  return bytes.subarray(start, start + 4).toString('latin1')
}

function lossySize(bytes: Buffer): ImageSize | null {
  const hasSignature = VP8_SIGNATURE.every(
    (value, index) => bytes[23 + index] === value,
  )
  if (!hasSignature || bytes.length < 30) return null
  return {
    width: bytes.readUInt16LE(26) & FOURTEEN_BITS,
    height: bytes.readUInt16LE(28) & FOURTEEN_BITS,
  }
}

function losslessSize(bytes: Buffer): ImageSize | null {
  if (bytes[20] !== VP8L_SIGNATURE || bytes.length < 25) return null
  const bits = bytes.readUInt32LE(21)
  return {
    width: (bits & FOURTEEN_BITS) + 1,
    height: ((bits >> 14) & FOURTEEN_BITS) + 1,
  }
}

function extendedSize(bytes: Buffer): ImageSize | null {
  if (bytes.length < 30) return null
  return {
    width: bytes.readUIntLE(24, 3) + 1,
    height: bytes.readUIntLE(27, 3) + 1,
  }
}

export function webpSize(bytes: Buffer): ImageSize | null {
  if (bytes.length < 16) return null
  if (textAt(bytes, 0) !== RIFF || textAt(bytes, 8) !== WEBP) return null
  const chunk = textAt(bytes, 12)
  if (chunk === 'VP8 ') return lossySize(bytes)
  if (chunk === 'VP8L') return losslessSize(bytes)
  if (chunk === 'VP8X') return extendedSize(bytes)
  return null
}
