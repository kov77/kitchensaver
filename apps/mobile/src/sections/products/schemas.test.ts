import i18next from 'i18next'

import { confirmProductSchema } from './schemas'

const VALID = {
  productName: 'Brand loaf',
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
  it('accepts a filled form', () => {
    expect(confirmProductSchema.safeParse(VALID).success).toBe(true)
  })

  it('accepts a form without a product name and trims a blank one', () => {
    const result = confirmProductSchema.safeParse({
      ...VALID,
      productName: '   ',
    })

    expect(result.success && result.data.productName).toBe('')
  })

  it('asks for the ingredient text with the shared text', () => {
    expect(issueMessages({ ...VALID, ingredientsText: '' })).toEqual([
      i18next.t('common:errors-required'),
    ])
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
