import type { DatePart } from '@/utils/types'

export const DATE_PART_MAX_LENGTH: Record<DatePart, number> = {
  day: 2,
  month: 2,
  year: 4,
}
