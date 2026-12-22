import {
  DAY_FIRST_ORDER,
  DISPLAY_DATE_FORMAT,
  DISPLAY_DATE_LOCALE,
  DISPLAY_DAY_FORMAT,
  EMPTY_DATE_PARTS,
  MONTH_FIRST_LANGUAGES,
  MONTH_FIRST_ORDER,
  PLAN_PERIOD_DAY_FORMAT,
} from '@/core/constants'
import type { DateParts } from './types'

const MONTH_NUMBER_OFFSET = 1
const DATE_PART_LENGTH = 2
const DAY_OR_MONTH_PATTERN = /^\d{1,2}$/
const YEAR_PATTERN = /^\d{4}$/

export function toIsoDate(date: Date) {
  const year = String(date.getFullYear())
  const month = String(date.getMonth() + MONTH_NUMBER_OFFSET)
  const day = String(date.getDate())
  return [
    year,
    month.padStart(DATE_PART_LENGTH, '0'),
    day.padStart(DATE_PART_LENGTH, '0'),
  ].join('-')
}

export function formatDisplayDate(date: Date) {
  return new Intl.DateTimeFormat(
    DISPLAY_DATE_LOCALE,
    DISPLAY_DATE_FORMAT,
  ).format(date)
}

export function formatDisplayDay(date: Date) {
  return new Intl.DateTimeFormat(
    DISPLAY_DATE_LOCALE,
    DISPLAY_DAY_FORMAT,
  ).format(date)
}

function getLastDayOfMonth(year: number, monthIndex: number) {
  return new Date(year, monthIndex + MONTH_NUMBER_OFFSET, 0).getDate()
}

export function subtractYears(date: Date, years: number) {
  const year = date.getFullYear() - years
  const month = date.getMonth()
  const day = Math.min(date.getDate(), getLastDayOfMonth(year, month))
  return new Date(year, month, day)
}

export function addYears(date: Date, years: number) {
  return subtractYears(date, -years)
}

export function parseIsoDate(isoDate: string) {
  const [year = 0, month = 0, day = 0] = isoDate.split('-').map(Number)
  return new Date(year, month - MONTH_NUMBER_OFFSET, day)
}

export function addDays(date: Date, days: number) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days)
}

export function toDateParts(date: Date | null): DateParts {
  if (!date) return EMPTY_DATE_PARTS
  return {
    day: String(date.getDate()),
    month: String(date.getMonth() + MONTH_NUMBER_OFFSET),
    year: String(date.getFullYear()),
  }
}

export function hasEmptyDatePart(parts: DateParts) {
  return Object.values(parts).some((part) => part.trim() === '')
}

export function fromDateParts({ day, month, year }: DateParts) {
  const dayText = day.trim()
  const monthText = month.trim()
  const yearText = year.trim()
  if (
    !DAY_OR_MONTH_PATTERN.test(dayText) ||
    !DAY_OR_MONTH_PATTERN.test(monthText) ||
    !YEAR_PATTERN.test(yearText)
  ) {
    return null
  }
  const dayNumber = Number(dayText)
  const monthIndex = Number(monthText) - MONTH_NUMBER_OFFSET
  const yearNumber = Number(yearText)
  const date = new Date(yearNumber, monthIndex, dayNumber)
  const isSameDay =
    date.getFullYear() === yearNumber &&
    date.getMonth() === monthIndex &&
    date.getDate() === dayNumber
  return isSameDay ? date : null
}

export function getDatePartOrder(language: string) {
  const isMonthFirst = MONTH_FIRST_LANGUAGES.some((prefix) =>
    language.startsWith(prefix),
  )
  return isMonthFirst ? MONTH_FIRST_ORDER : DAY_FIRST_ORDER
}

export function formatPlanPeriod(periodStart: string, days: number) {
  const { format } = new Intl.DateTimeFormat(
    DISPLAY_DATE_LOCALE,
    PLAN_PERIOD_DAY_FORMAT,
  )
  const start = parseIsoDate(periodStart)
  if (days === 1) return format(start)
  return `${format(start)} – ${format(addDays(start, days - 1))}`
}
