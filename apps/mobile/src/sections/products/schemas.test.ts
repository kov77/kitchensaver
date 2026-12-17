import i18next from 'i18next'

import { confirmProductSchema } from './schemas'

const VALID = {
  productName: 'Brand loaf',
  barcode: '',
  ingredientsText: 'wheat flour, water',
  contains: [],
  mayContain: [],
  isLabelRead: true,
}

function issueMessages(values: object) {
  const result = confirmProductSchema.safeParse(values)
  return result.success ? [] : result.error.issues.map(({ message }) => message)
}

describe('confirmProductSchema', () => {
  it('accepts a filled form without a barcode', () => {
    expect(confirmProductSchema.safeParse(VALID).success).toBe(true)
  })

  it('accepts a barcode of 8 to 14 digits only', () => {
    const accepted = ['12345678', '12345678901234']
    const rejected = ['1234567', '123456789012345', '1234abcd', '1234 5678']

    for (const barcode of accepted) {
      expect(
        confirmProductSchema.safeParse({ ...VALID, barcode }).success,
      ).toBe(true)
    }
    for (const barcode of rejected) {
      expect(issueMessages({ ...VALID, barcode })).toEqual([
        i18next.t('products:errors-barcode'),
      ])
    }
  })

  it('asks for the required fields with the shared text', () => {
    const required = i18next.t('common:errors-required')

    expect(issueMessages({ ...VALID, productName: '   ' })).toEqual([required])
    expect(issueMessages({ ...VALID, ingredientsText: '' })).toEqual([required])
  })

  it('rejects an ingredient text without a letter or a digit', () => {
    expect(issueMessages({ ...VALID, ingredientsText: ' - , . ' })).toEqual([
      i18next.t('common:errors-required'),
    ])
  })

  it('does not let the form be saved before the label is read', () => {
    expect(issueMessages({ ...VALID, isLabelRead: false })).toEqual([
      i18next.t('common:errors-required'),
    ])
  })

  it('limits the product name and the ingredient text', () => {
    expect(
      confirmProductSchema.safeParse({
        ...VALID,
        productName: 'a'.repeat(121),
      }).success,
    ).toBe(false)
    expect(
      confirmProductSchema.safeParse({
        ...VALID,
        ingredientsText: 'a'.repeat(2001),
      }).success,
    ).toBe(false)
    expect(
      confirmProductSchema.safeParse({
        ...VALID,
        productName: 'a'.repeat(120),
        ingredientsText: 'a'.repeat(2000),
      }).success,
    ).toBe(true)
  })
})
