import { MAX_PROFILE_AGE, MIN_PROFILE_AGE } from '@/core/constants'
import { subtractYears, toDateParts } from '@/utils/dates'

import { createProfileSchema } from './schemas'

const TODAY = new Date(2026, 10, 18, 15, 30)
const AGE_OUT_OF_RANGE = 'The age must be between 18 and 120.'

const profileSchema = createProfileSchema({
  minimumDate: subtractYears(TODAY, MAX_PROFILE_AGE),
  maximumDate: subtractYears(TODAY, MIN_PROFILE_AGE),
})

function partErrors(dateOfBirth: { day: string; month: string; year: string }) {
  const result = profileSchema.safeParse({ name: 'Alex', dateOfBirth })
  return result.success ? [] : result.error.issues.map(({ message }) => message)
}

function dateErrors(dateOfBirth: Date | null) {
  const result = profileSchema.safeParse({
    name: 'Alex',
    dateOfBirth: toDateParts(dateOfBirth),
  })
  return result.success ? [] : result.error.issues.map(({ message }) => message)
}

describe('profile schema date of birth', () => {
  it('requires the adult minimum age of 18', () => {
    expect(MIN_PROFILE_AGE).toBe(18)
  })

  it('accepts a person who turns 18 today, whatever the time of day', () => {
    expect(dateErrors(new Date(2008, 10, 18, 23, 59))).toEqual([])
    expect(dateErrors(new Date(2008, 10, 18, 0, 0))).toEqual([])
  })

  it('rejects a person who turns 18 tomorrow', () => {
    expect(dateErrors(new Date(2008, 10, 19))).toEqual([AGE_OUT_OF_RANGE])
  })

  it('rejects a teenager', () => {
    expect(dateErrors(new Date(2011, 5, 1))).toEqual([AGE_OUT_OF_RANGE])
  })

  it('accepts the oldest allowed date and rejects the day before it', () => {
    expect(dateErrors(new Date(1906, 10, 18, 12))).toEqual([])
    expect(dateErrors(new Date(1906, 10, 17))).toEqual([AGE_OUT_OF_RANGE])
  })

  it('asks for a date when none is chosen', () => {
    expect(dateErrors(null)).toEqual(['This field is required.'])
  })

  it('asks for every part of the date', () => {
    expect(partErrors({ day: '15', month: '', year: '1990' })).toEqual([
      'This field is required.',
    ])
  })

  it.each([
    ['31 April', { day: '31', month: '4', year: '1990' }],
    ['29 February of a common year', { day: '29', month: '2', year: '1991' }],
    ['a thirteenth month', { day: '1', month: '13', year: '1990' }],
    ['a two digit year', { day: '1', month: '1', year: '90' }],
    ['letters', { day: 'a', month: '1', year: '1990' }],
  ])('refuses %s as a date that does not exist', (_name, parts) => {
    expect(partErrors(parts)).toEqual(['Enter a real date.'])
  })

  it('accepts 29 February of a leap year', () => {
    expect(partErrors({ day: '29', month: '2', year: '1992' })).toEqual([])
  })
})
