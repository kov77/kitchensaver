import { describe, expect, it } from 'vitest'

import {
  databaseNameOf,
  hostOf,
  parseImageUploadArguments,
  parseImportArguments,
  parseRecipeImportArguments,
  parseReleaseArguments,
  parseReviewArguments,
  parseTechniqueUploadArguments,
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

describe('parseRecipeImportArguments', () => {
  const recipeArguments = [
    '--foods',
    'foods.json',
    '--recipes',
    'recipes',
    '--confirm-database',
    'dev',
    '--confirm-host',
    'localhost:5432',
  ]

  it('reads the foods file, the recipe folder and the confirmations', () => {
    expect(parseRecipeImportArguments(recipeArguments)).toEqual({
      foodsFile: 'foods.json',
      recipesDirectory: 'recipes',
      confirmDatabase: 'dev',
      confirmHost: 'localhost:5432',
    })
  })

  it.each([
    [[]],
    [recipeArguments.slice(2)],
    [recipeArguments.slice(0, 6)],
    [[...recipeArguments, '--update-drafts']],
    [[...recipeArguments, '--recipes', 'other']],
  ])('rejects %j', (argv) => {
    expect(() => parseRecipeImportArguments(argv)).toThrow('Usage')
  })
})

describe('parseReviewArguments', () => {
  const confirmations = [
    '--confirm-database',
    'dev',
    '--confirm-host',
    'localhost:5432',
  ]
  const target = ['--slug', 'shakshuka', '--version', '1']
  const hash = ['--input-hash', 'abcdef123456']

  it('lists with only the confirmations', () => {
    expect(parseReviewArguments(['list', ...confirmations]).command).toBe(
      'list',
    )
  })

  it('shows a version', () => {
    expect(
      parseReviewArguments(['show', ...target, ...confirmations]),
    ).toMatchObject({ command: 'show', slug: 'shakshuka', version: 1 })
  })

  it('approves with a reviewer and the shown hash', () => {
    expect(
      parseReviewArguments([
        'approve',
        ...target,
        '--reviewer',
        'Founder',
        ...hash,
        ...confirmations,
      ]),
    ).toMatchObject({ reviewer: 'Founder', inputHashPrefix: 'abcdef123456' })
  })

  it('publishes with the shown hash and no reviewer', () => {
    expect(
      parseReviewArguments(['publish', ...target, ...hash, ...confirmations])
        .command,
    ).toBe('publish')
  })

  it('reports without extra options', () => {
    expect(parseReviewArguments(['report', ...confirmations]).command).toBe(
      'report',
    )
  })

  it('approves a batch with a reviewer and the batch hash', () => {
    expect(
      parseReviewArguments([
        'approve-batch',
        '--reviewer',
        'Founder',
        '--batch-hash',
        'abcdef1234567890',
        '--slug-prefix',
        'wave',
        ...confirmations,
      ]),
    ).toMatchObject({
      command: 'approve-batch',
      reviewer: 'Founder',
      batchHashPrefix: 'abcdef1234567890',
      slugPrefix: 'wave',
    })
  })

  it('reads the flags the founder accepts for a batch', () => {
    expect(
      parseReviewArguments([
        'report',
        '--accept',
        'ESTIMATED_FOOD,UNVERIFIED_COMPOSITION',
        ...confirmations,
      ]).accept,
    ).toEqual(['ESTIMATED_FOOD', 'UNVERIFIED_COMPOSITION'])
  })

  it('accepts no flag by default', () => {
    expect(parseReviewArguments(['report', ...confirmations]).accept).toEqual(
      [],
    )
  })

  it.each([
    [[]],
    [['remove', ...confirmations]],
    [['list']],
    [['show', '--slug', 'shakshuka', ...confirmations]],
    [['show', ...target, ...confirmations, '--version', '2']],
    [['show', '--slug', 'shakshuka', '--version', 'x', ...confirmations]],
    [['approve', ...target, ...hash, ...confirmations]],
    [['approve', ...target, '--reviewer', ' ', ...hash, ...confirmations]],
    [['approve', ...target, '--reviewer', 'Founder', ...confirmations]],
    [['publish', ...target, ...confirmations]],
    [['report', '--accept', 'ENERGY_MISMATCH', ...confirmations]],
    [['report', '--accept', 'ESTIMATED_FOOD,', ...confirmations]],
    [['approve-batch', '--batch-hash', 'abcdef1234567890', ...confirmations]],
    [['approve-batch', '--reviewer', 'Founder', ...confirmations]],
  ])('rejects %j', (argv) => {
    expect(() => parseReviewArguments(argv)).toThrow('Usage')
  })
})

describe('parseReleaseArguments', () => {
  const base = [
    '--release',
    'release.json',
    '--foods',
    'foods.json',
    '--recipes',
    'recipes',
    '--confirm-database',
    'dev',
    '--confirm-host',
    'localhost:5432',
  ]

  it('reads a check without a reviewer', () => {
    expect(parseReleaseArguments([...base, '--check'])).toMatchObject({
      isCheck: true,
      reviewer: undefined,
      accept: [],
    })
  })

  it('needs a reviewer to publish', () => {
    expect(() => parseReleaseArguments(base)).toThrow(/Usage/)
    expect(
      parseReleaseArguments([
        ...base,
        '--reviewer',
        'Founder',
        '--accept',
        'ESTIMATED_FOOD,UNVERIFIED_COMPOSITION',
      ]),
    ).toMatchObject({
      isCheck: false,
      reviewer: 'Founder',
      accept: ['ESTIMATED_FOOD', 'UNVERIFIED_COMPOSITION'],
    })
  })

  it('never accepts a flag that is not acceptable', () => {
    expect(() =>
      parseReleaseArguments([
        ...base,
        '--check',
        '--accept',
        'ENERGY_MISMATCH',
      ]),
    ).toThrow(/Usage/)
  })
})

describe('parseImageUploadArguments', () => {
  const base = [
    '--release',
    'release',
    '--confirm-database',
    'dev',
    '--confirm-host',
    'localhost:5432',
    '--confirm-bucket',
    'kitchensaver-catalog-dev',
  ]

  it('reads every option and a check', () => {
    expect(parseImageUploadArguments([...base, '--check'])).toEqual({
      releaseDirectory: 'release',
      isCheck: true,
      confirmDatabase: 'dev',
      confirmHost: 'localhost:5432',
      confirmBucket: 'kitchensaver-catalog-dev',
    })
    expect(parseImageUploadArguments(base).isCheck).toBe(false)
  })

  it('needs the bucket to be confirmed', () => {
    expect(() => parseImageUploadArguments(base.slice(0, 6))).toThrow(/Usage/)
  })

  it('refuses an option given twice', () => {
    expect(() =>
      parseImageUploadArguments([...base, '--confirm-bucket', 'other']),
    ).toThrow(/Usage/)
  })
})

describe('parseTechniqueUploadArguments', () => {
  const base = [
    '--source',
    'techniques/webp',
    '--confirm-bucket',
    'kitchensaver-catalog-dev',
  ]

  it('reads the source, the bucket and a check without a database', () => {
    expect(parseTechniqueUploadArguments([...base, '--check'])).toEqual({
      sourceDirectory: 'techniques/webp',
      isCheck: true,
      confirmBucket: 'kitchensaver-catalog-dev',
    })
    expect(parseTechniqueUploadArguments(base).isCheck).toBe(false)
  })

  it('needs the bucket to be confirmed', () => {
    expect(() => parseTechniqueUploadArguments(base.slice(0, 2))).toThrow(
      /Usage/,
    )
  })

  it('refuses an option of the recipe image upload', () => {
    expect(() =>
      parseTechniqueUploadArguments([...base, '--release', 'release']),
    ).toThrow(/Usage/)
  })
})
