import js from '@eslint/js'
import prettier from 'eslint-config-prettier'
import globals from 'globals'
import tseslint from 'typescript-eslint'

const MOBILE_SRC = 'apps/mobile/src'
const MAX_SECTION_FOLDER_DEPTH = 3

function layerTarget(name, aliasFolder = name) {
  return [`@/${aliasFolder}/**`, `../**/${name}/**`]
}

function toPatterns(layer, targets) {
  return targets.flat().map((group) => ({
    group: [group],
    message: `${layer} must not import from ${group}`,
  }))
}

function restrictImports(layer, targets) {
  return {
    files: [`${MOBILE_SRC}/${layer}/**/*.{ts,tsx}`],
    rules: {
      'no-restricted-imports': [
        'error',
        { patterns: toPatterns(layer, targets) },
      ],
    },
  }
}

function restrictSiblingSections(depth) {
  const insideSection = '*/'.repeat(depth)
  return {
    files: [`${MOBILE_SRC}/sections/${insideSection}*.{ts,tsx}`],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            ...toPatterns('sections', [SECTIONS]),
            {
              regex: `^(\\.\\./){${depth}}[^.]`,
              message:
                'a section must not import another section; use ./ for its own files',
            },
          ],
        },
      ],
    },
  }
}

const MOLECULES = layerTarget('molecules', 'components/molecules')
const ORGANISMS = layerTarget('organisms', 'components/organisms')
const TEMPLATES = layerTarget('templates', 'components/templates')
const COMPONENTS = layerTarget('components')
const SECTIONS = layerTarget('sections')
const CORE = layerTarget('core')
const API = layerTarget('api')
const UTILS = layerTarget('utils')

const mobileLayerRules = [
  restrictImports('components/atoms', [
    MOLECULES,
    ORGANISMS,
    TEMPLATES,
    SECTIONS,
    CORE,
    API,
  ]),
  restrictImports('components/molecules', [
    ORGANISMS,
    TEMPLATES,
    SECTIONS,
    CORE,
    API,
  ]),
  restrictImports('components/organisms', [TEMPLATES, SECTIONS, API]),
  restrictImports('components/templates', [SECTIONS, API]),
  restrictImports('core', [COMPONENTS, SECTIONS]),
  restrictImports('utils', [COMPONENTS, SECTIONS, API]),
  restrictImports('api', [COMPONENTS, SECTIONS]),
  restrictImports('theme', [COMPONENTS, SECTIONS, CORE, API, UTILS]),
  restrictImports('sections', [SECTIONS]),
  ...Array.from({ length: MAX_SECTION_FOLDER_DEPTH }, (_, index) =>
    restrictSiblingSections(index + 1),
  ),
]

const apiBoundaryRules = [
  {
    files: ['apps/api/src/**/*.controller.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: [
                '@prisma/**',
                '**/generated/prisma/**',
                '**/prisma/**',
                '**/prisma-errors*',
              ],
              message: 'controllers must not use Prisma',
            },
          ],
        },
      ],
    },
  },
]

const nutritionPurityRules = [
  {
    files: ['packages/nutrition/src/**/*.ts'],
    ignores: ['**/*.test.ts', '**/test-support/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              regex: '^(?!\\.{1,2}/)',
              message: 'nutrition must not import packages or Node modules',
            },
          ],
        },
      ],
    },
  },
]

export default tseslint.config(
  {
    ignores: [
      '**/node_modules/**',
      '**/dist/**',
      '**/build/**',
      '**/coverage/**',
      '**/.expo/**',
      '**/generated/**',
    ],
  },
  js.configs.recommended,
  tseslint.configs.recommended,
  {
    languageOptions: {
      globals: { ...globals.node },
    },
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-unused-vars': [
        'error',
        {
          argsIgnorePattern: '^_',
          varsIgnorePattern: '^_',
          caughtErrorsIgnorePattern: '^_',
        },
      ],
      eqeqeq: ['error', 'always'],
      'no-else-return': 'error',
    },
  },
  {
    files: ['**/*.{ts,tsx}'],
    ignores: ['apps/api/*.config.ts', 'packages/nutrition/*.config.ts'],
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      '@typescript-eslint/no-floating-promises': 'error',
      '@typescript-eslint/no-misused-promises': 'error',
      '@typescript-eslint/switch-exhaustiveness-check': 'error',
    },
  },
  ...mobileLayerRules,
  ...apiBoundaryRules,
  ...nutritionPurityRules,
  prettier,
)
