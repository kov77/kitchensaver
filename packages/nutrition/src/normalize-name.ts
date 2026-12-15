const COMBINING_MARKS = /\p{M}/gu
const INVISIBLE_CHARACTERS = /[\u00ad\u200b-\u200d\u2060\ufeff]/g
const LETTER_OR_DIGIT = /[\p{L}\p{N}]/u
const MIN_STEM_LENGTH = 3

export function normalizeName(name: string) {
  return name.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim()
}

export function normalizeLabelText(text: string) {
  return normalizeName(
    text
      .normalize('NFKD')
      .replace(COMBINING_MARKS, '')
      .replace(INVISIBLE_CHARACTERS, ''),
  )
}

export function labelSearchForms(phrase: string) {
  const normalized = normalizeLabelText(phrase)
  const stems = ['es', 's']
    .filter((ending) => normalized.endsWith(ending))
    .map((ending) => normalized.slice(0, -ending.length))
  return [normalized, ...stems].filter(
    (form, index) =>
      form !== '' && (index === 0 || form.length >= MIN_STEM_LENGTH),
  )
}

export function hasLetterOrDigit(text: string) {
  return LETTER_OR_DIGIT.test(normalizeLabelText(text))
}
