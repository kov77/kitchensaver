export function toDbDate(isoDate: string) {
  return new Date(`${isoDate}T00:00:00.000Z`)
}

export function toIsoDate(date: Date) {
  return date.toISOString().slice(0, 10)
}

export function encodeCursor(id: string) {
  return Buffer.from(id, 'utf8').toString('base64url')
}

export function decodeCursor(cursor: string) {
  return Buffer.from(cursor, 'base64url').toString('utf8')
}
