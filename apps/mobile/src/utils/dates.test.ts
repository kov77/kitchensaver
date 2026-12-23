import {
  addDays,
  addYears,
  formatDisplayDate,
  formatDisplayDay,
  formatPlanPeriod,
  parseIsoDate,
  subtractYears,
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
    expect(formatDisplayDate(new Date(2010, 2, 4))).toBe('Mar 4, 2010')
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
    expect(formatDisplayDay(new Date(2026, 11, 7))).toMatch(/^Mon, Dec 7$/)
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

describe('formatPlanPeriod', () => {
  it('writes one date for one day', () => {
    expect(formatPlanPeriod('2026-12-07', 1)).toBe('Dec\u00a07')
  })

  it('writes the first and the last day for several days, each kept on one line', () => {
    expect(formatPlanPeriod('2026-12-30', 3)).toBe('Dec\u00a030 – Jan\u00a01')
  })
})
