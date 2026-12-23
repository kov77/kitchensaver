import { screen, userEvent, waitFor } from '@testing-library/react-native'

import { apiClient } from '@/api/apiClient'
import type { MenuRecipe } from '@/api/types'
import { apiError } from '@/test-utils/apiError'
import { apiResult } from '@/test-utils/apiResult'
import { renderWithQuery } from '@/test-utils/renderWithQuery'

import { MealSummary } from './MealSummary'

jest.mock('@/api/apiClient', () => ({
  apiClient: { GET: jest.fn(), POST: jest.fn(), DELETE: jest.fn() },
}))

const SOUP: MenuRecipe = {
  images: [],
  recipeId: 'recipe-1',
  recipeVersionId: 'version-1',
  slug: 'soup',
  version: 1,
  title: 'Soup',
  cuisine: 'Mediterranean',
  totalMinutes: 20,
  kcalPerServing: 400,
}

function answerMarks(favoriteIds: string[], dislikedIds: string[] = []) {
  jest.mocked(apiClient.GET).mockImplementation(async (path) =>
    apiResult(200, {
      recipeIds:
        path === '/api/v1/disliked-recipes/ids' ? dislikedIds : favoriteIds,
    }),
  )
}

async function renderSummary(isKept = false) {
  await renderWithQuery(
    <MealSummary
      mealType="DINNER"
      recipe={SOUP}
      servingsNeeded={2}
      accessibilityHint="Opens the recipe"
      isKept={isKept}
      actions={[]}
      onPress={jest.fn()}
    />,
  )
  return userEvent.setup()
}

beforeEach(() => {
  jest.clearAllMocks()
})

describe('MealSummary', () => {
  it('adds a dish to the favorites from its menu', async () => {
    answerMarks([])
    jest.mocked(apiClient.POST).mockResolvedValue(apiResult(200, {}))
    const user = await renderSummary()

    await user.press(screen.getByRole('button', { name: 'More for Soup' }))
    const add = screen.getByRole('menuitem', { name: 'Add to favorites' })
    await waitFor(() => expect(add).toBeEnabled())
    await user.press(add)

    expect(apiClient.POST).toHaveBeenCalledWith('/api/v1/favorites', {
      body: { recipeId: 'recipe-1' },
    })
  })

  it('shows that a dish is a favorite and removes it from its menu', async () => {
    answerMarks(['recipe-1'])
    jest.mocked(apiClient.DELETE).mockResolvedValue(apiResult(204))
    const user = await renderSummary()
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: /Soup.*In favorites$/ }),
      ).toBeTruthy(),
    )

    await user.press(screen.getByRole('button', { name: 'More for Soup' }))
    await user.press(
      screen.getByRole('menuitem', { name: 'Remove from favorites' }),
    )

    expect(apiClient.DELETE).toHaveBeenCalledWith(
      '/api/v1/favorites/{recipeId}',
      { params: { path: { recipeId: 'recipe-1' } } },
    )
  })

  it('marks a dish as not for me from its menu', async () => {
    answerMarks([])
    jest.mocked(apiClient.POST).mockResolvedValue(apiResult(200, {}))
    const user = await renderSummary()

    await user.press(screen.getByRole('button', { name: 'More for Soup' }))
    const notForMe = screen.getByRole('menuitem', { name: 'Not for me' })
    await waitFor(() => expect(notForMe).toBeEnabled())
    await user.press(notForMe)

    expect(apiClient.POST).toHaveBeenCalledWith('/api/v1/disliked-recipes', {
      body: { recipeId: 'recipe-1' },
    })
  })

  it('shows that a dish is not for me and removes the mark from its menu', async () => {
    answerMarks([], ['recipe-1'])
    jest.mocked(apiClient.DELETE).mockResolvedValue(apiResult(204))
    const user = await renderSummary()
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: /Soup.*Not for me$/ }),
      ).toBeTruthy(),
    )

    await user.press(screen.getByRole('button', { name: 'More for Soup' }))
    expect(
      screen.getByRole('menuitem', { name: 'Add to favorites' }),
    ).toBeTruthy()
    await user.press(
      screen.getByRole('menuitem', { name: 'Remove from Not for me' }),
    )

    expect(apiClient.DELETE).toHaveBeenCalledWith(
      '/api/v1/disliked-recipes/{recipeId}',
      { params: { path: { recipeId: 'recipe-1' } } },
    )
  })

  it('keeps the favorite in the menu when the not for me list fails to load', async () => {
    jest
      .mocked(apiClient.GET)
      .mockImplementation(async (path) =>
        path === '/api/v1/disliked-recipes/ids'
          ? apiError(500, 'INTERNAL_ERROR')
          : apiResult(200, { recipeIds: [] }),
      )
    const user = await renderSummary()

    await user.press(screen.getByRole('button', { name: 'More for Soup' }))

    await waitFor(() =>
      expect(
        screen.getByRole('menuitem', { name: 'Add to favorites' }),
      ).toBeEnabled(),
    )
    expect(screen.getByRole('menuitem', { name: 'Not for me' })).toBeDisabled()
  })

  it('says when a dish is kept while others are replaced', async () => {
    answerMarks([])
    await renderSummary(true)

    expect(
      screen.getByRole('button', {
        name: /Soup.*Kept when dishes are replaced$/,
      }),
    ).toBeTruthy()
  })
})
