import { toggleInSet } from './sets'

describe('toggleInSet', () => {
  it('adds a value that is missing and keeps the original set', () => {
    const original = new Set(['a'])

    expect([...toggleInSet(original, 'b')]).toEqual(['a', 'b'])
    expect([...original]).toEqual(['a'])
  })

  it('removes a value that is present', () => {
    expect([...toggleInSet(new Set(['a', 'b']), 'a')]).toEqual(['b'])
  })
})
