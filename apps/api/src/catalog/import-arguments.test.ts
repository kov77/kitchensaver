import { describe, expect, it } from 'vitest'

import {
  databaseNameOf,
  hostOf,
  parseImportArguments,
} from './import-arguments.js'

const complete = [
  '--file',
  'foods.json',
  '--confirm-database',
  'dev',
  '--confirm-host',
  'localhost:5432',
]

describe('parseImportArguments', () => {
  it('reads the file, the confirmed database and the confirmed host', () => {
    expect(parseImportArguments(complete)).toEqual({
      file: 'foods.json',
      confirmDatabase: 'dev',
      confirmHost: 'localhost:5432',
      updateDrafts: false,
    })
  })

  it('turns draft updates on only with the flag', () => {
    expect(
      parseImportArguments([...complete, '--update-drafts']).updateDrafts,
    ).toBe(true)
  })

  it.each([
    [[]],
    [['--file', 'foods.json', '--confirm-database', 'dev']],
    [['--file', 'foods.json', '--confirm-host', 'h']],
    [['--confirm-database', 'dev', '--confirm-host', 'h']],
    [[...complete, '--force', 'yes']],
    [[...complete, '--file', 'other.json']],
    [
      [
        'file',
        'foods.json',
        '--confirm-database',
        'dev',
        '--confirm-host',
        'h',
      ],
    ],
    [[...complete.slice(0, 5)]],
  ])('refuses %j', (argv) => {
    expect(() => parseImportArguments(argv)).toThrow()
  })
})

describe('the target of a connection address', () => {
  const url =
    'postgresql://user:secret@db.example.com:6543/kitchen_dev?sslmode=require'

  it('returns the database name without the rest of the address', () => {
    expect(databaseNameOf(url)).toBe('kitchen_dev')
  })

  it('returns the host and port without the credentials', () => {
    expect(hostOf(url)).toBe('db.example.com:6543')
    expect(hostOf(url)).not.toContain('secret')
  })
})
