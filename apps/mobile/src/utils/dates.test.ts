import {
  addDays,
  addYears,
  formatDisplayDate,
  formatDisplayDay,
  formatPlanPeriod,
  fromDateParts,
  getDatePartOrder,
  hasEmptyDatePart,
  parseIsoDate,
  subtractYears,
  toDateParts,
  toIsoDate,
} from './dates'

describe('toIsoDate', () => {
  it('uses the local calendar date, not the UTC one', () => {
    expect(toIsoDate(new Date(2010, 0, 5, 23, 59))).toBe('2010-01-05')
  })

  it('pads month and day', () => {
    expect(toIsoDate(new Date(1999, 8, 3))).toBe('1999-09-03')
  })
})

describe('formatDisplayDate', () => {
  it('writes the month as a word so day and month cannot be confused', () => {
    expect(formatDisplayDate(new Date(2010, 2, 4))).toBe('4 March 2010')
  })
})

describe('subtractYears', () => {
  it('moves back by whole years and leaves the original untouched', () => {
    const today = new Date(2026, 10, 18)

    expect(toIsoDate(subtractYears(today, 13))).toBe('2013-11-18')
    expect(toIsoDate(today)).toBe('2026-11-18')
  })

  it('uses the last day of February when the leap day has no counterpart', () => {
    expect(toIsoDate(subtractYears(new Date(2028, 1, 29), 18))).toBe(
      '2010-02-28',
    )
  })

  it('keeps the leap day when the target year has one', () => {
    expect(toIsoDate(subtractYears(new Date(2028, 1, 29), 120))).toBe(
      '1908-02-29',
    )
  })
})

describe('parseIsoDate', () => {
  it('reads the calendar date in local time', () => {
    const date = parseIsoDate('1990-03-04')

    expect(date.getFullYear()).toBe(1990)
    expect(date.getMonth()).toBe(2)
    expect(date.getDate()).toBe(4)
  })

  it('round-trips with toIsoDate', () => {
    expect(toIsoDate(parseIsoDate('2000-02-29'))).toBe('2000-02-29')
  })
})

describe('addYears', () => {
  it('moves the date forward by whole years', () => {
    expect(toIsoDate(addYears(new Date(2026, 11, 3), 1))).toBe('2027-12-03')
  })

  it('moves a leap day to the last day of February', () => {
    expect(toIsoDate(addYears(new Date(2028, 1, 29), 1))).toBe('2029-02-28')
  })
})

describe('formatDisplayDay', () => {
  it('names the weekday and writes the month as a word', () => {
    expect(formatDisplayDay(new Date(2026, 11, 7))).toMatch(
      /^Monday,? 7 December$/,
    )
  })
})

describe('addDays', () => {
  it('crosses a month and a year end', () => {
    expect(toIsoDate(addDays(new Date(2026, 11, 30), 3))).toBe('2027-01-02')
  })

  it('does not move the date for zero days', () => {
    expect(toIsoDate(addDays(new Date(2026, 11, 7), 0))).toBe('2026-12-07')
  })

  it('does not change the date it is given', () => {
    const start = new Date(2026, 11, 7)
    addDays(start, 5)
    expect(toIsoDate(start)).toBe('2026-12-07')
  })
})

describe('date parts', () => {
  it('turns a date into parts and back to the same calendar day', () => {
    const date = new Date(1990, 4, 15)

    expect(toDateParts(date)).toEqual({ day: '15', month: '5', year: '1990' })
    expect(fromDateParts(toDateParts(date))).toEqual(date)
  })

  it('gives empty parts without a date', () => {
    expect(toDateParts(null)).toEqual({ day: '', month: '', year: '' })
    expect(hasEmptyDatePart(toDateParts(null))).toBe(true)
  })

  it('accepts leading zeros and spaces around the numbers', () => {
    expect(fromDateParts({ day: ' 05', month: '03 ', year: '2000' })).toEqual(
      new Date(2000, 2, 5),
    )
  })

  it.each([
    { day: '31', month: '4', year: '1990' },
    { day: '29', month: '2', year: '1900' },
    { day: '0', month: '1', year: '1990' },
    { day: '1', month: '0', year: '1990' },
    { day: '1', month: '1', year: '19900' },
  ])('finds no date for %j', (parts) => {
    expect(fromDateParts(parts)).toBeNull()
  })

  it('accepts 29 February of 2000, a leap year', () => {
    expect(fromDateParts({ day: '29', month: '2', year: '2000' })).toEqual(
      new Date(2000, 1, 29),
    )
  })

  it('puts the month first only for English', () => {
    expect(getDatePartOrder('en')).toEqual(['month', 'day', 'year'])
    expect(getDatePartOrder('en-CA')).toEqual(['month', 'day', 'year'])
    expect(getDatePartOrder('fr')).toEqual(['day', 'month', 'year'])
    expect(getDatePartOrder('es')).toEqual(['day', 'month', 'year'])
  })
})

describe('formatPlanPeriod', () => {
  it('writes one date for one day', () => {
    expect(formatPlanPeriod('2026-12-07', 1)).toBe('7 December 2026')
  })

  it('writes the first and the last day for several days', () => {
    expect(formatPlanPeriod('2026-12-30', 3)).toBe(
      '30 December 2026 – 1 January 2027',
    )
  })
})
