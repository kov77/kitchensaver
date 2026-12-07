export function encodeCursor(id: string) {
  return Buffer.from(id, 'utf8').toString('base64url')
}

export function decodeCursor(cursor: string) {
  return Buffer.from(cursor, 'base64url').toString('utf8')
}
