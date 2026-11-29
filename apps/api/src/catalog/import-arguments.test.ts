import { describe, expect, it } from 'vitest'

import { databaseNameOf, parseImportArguments } from './import-arguments.js'

describe('parseImportArguments', () => {
  it('reads the file and the confirmed database', () => {
    expect(
      parseImportArguments([
        '--file',
        'foods.json',
        '--confirm-database',
        'dev',
      ]),
    ).toEqual({ file: 'foods.json', confirmDatabase: 'dev' })
  })

  it.each([
    [[]],
    [['--file', 'foods.json']],
    [['--confirm-database', 'dev']],
    [['--file', 'foods.json', '--confirm-database']],
    [['--file', 'a', '--confirm-database', 'b', '--force', 'yes']],
    [['file', 'foods.json', '--confirm-database', 'dev']],
  ])('refuses %j', (argv) => {
    expect(() => parseImportArguments(argv)).toThrow()
  })
})

describe('databaseNameOf', () => {
  it('returns the database name without the rest of the address', () => {
    expect(
      databaseNameOf(
        'postgresql://user:secret@host:5432/kitchen_dev?sslmode=require',
      ),
    ).toBe('kitchen_dev')
  })
})
