import {
  DISPLAY_DATE_FORMAT,
  DISPLAY_DATE_LOCALE,
  DISPLAY_DAY_FORMAT,
  NO_BREAK_SPACE,
  PLAN_PERIOD_DAY_FORMAT,
} from '@/core/constants'

const MONTH_NUMBER_OFFSET = 1
const DATE_PART_LENGTH = 2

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

export function formatPlanPeriod(periodStart: string, days: number) {
  const formatter = new Intl.DateTimeFormat(
    DISPLAY_DATE_LOCALE,
    PLAN_PERIOD_DAY_FORMAT,
  )
  const formatDay = (date: Date) =>
    formatter.format(date).replaceAll(' ', NO_BREAK_SPACE)
  const start = parseIsoDate(periodStart)
  if (days === 1) return formatDay(start)
  return `${formatDay(start)} – ${formatDay(addDays(start, days - 1))}`
}
