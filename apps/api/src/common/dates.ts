export function toDbDate(isoDate: string) {
  return new Date(`${isoDate}T00:00:00.000Z`)
}

export function toIsoDate(date: Date) {
  return date.toISOString().slice(0, 10)
}
