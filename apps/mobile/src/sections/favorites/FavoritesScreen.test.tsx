import { screen, userEvent, waitFor } from '@testing-library/react-native'

import { apiClient } from '@/api/apiClient'
import type { RecipeMarkCard } from '@/api/types'
import { apiError } from '@/test-utils/apiError'
import { apiResult } from '@/test-utils/apiResult'
import { renderWithQuery } from '@/test-utils/renderWithQuery'

import { FavoritesScreen } from './FavoritesScreen'

jest.mock('@/api/apiClient', () => ({
  apiClient: { GET: jest.fn(), DELETE: jest.fn() },
}))

function recipe(id: string, title: string): RecipeMarkCard {
  return {
    images: [],
    recipeId: id,
    recipeVersionId: `${id}-version`,
    slug: id,
    title,
    summary: '',
    mealType: 'DINNER',
    cuisine: 'Mediterranean',
    difficulty: 1,
    totalMinutes: 30,
    activeMinutes: 15,
    isVegetarian: false,
    isVegan: false,
    markedAt: '2026-12-07T10:00:00.000Z',
  }
}

function page(items: RecipeMarkCard[], nextCursor: string | null = null) {
  return apiResult(200, { items, nextCursor })
}

function answerLists(
  favorites: ReturnType<typeof page>,
  disliked: ReturnType<typeof page>,
) {
  jest
    .mocked(apiClient.GET)
    .mockImplementation(async (path) =>
      path === '/api/v1/favorites' ? favorites : disliked,
    )
}

beforeEach(() => {
  jest.clearAllMocks()
})

describe('FavoritesScreen', () => {
  it('shows the favorites first and the not for me recipes on their own tab', async () => {
    const user = userEvent.setup()
    answerLists(
      page([recipe('r-1', 'Lemon chicken')]),
      page([recipe('r-2', 'Bean stew')]),
    )
    await renderWithQuery(<FavoritesScreen />)

    expect(await screen.findByText('Lemon chicken')).toBeOnTheScreen()
    expect(screen.getByText('Mediterranean · 30 min')).toBeOnTheScreen()
    expect(screen.queryByText('Bean stew')).not.toBeOnTheScreen()
    expect(screen.getByRole('tab', { name: 'Liked' })).toBeSelected()

    await user.press(screen.getByRole('tab', { name: 'Not for me' }))

    expect(await screen.findByText('Bean stew')).toBeOnTheScreen()
    expect(screen.queryByText('Lemon chicken')).not.toBeOnTheScreen()
    expect(screen.getByRole('tab', { name: 'Not for me' })).toBeSelected()
  })

  it('says when a list is empty', async () => {
    const user = userEvent.setup()
    answerLists(page([]), page([]))
    await renderWithQuery(<FavoritesScreen />)

    expect(
      await screen.findByText('No favorites yet. Add one from a meal.'),
    ).toBeOnTheScreen()
    await user.press(screen.getByRole('tab', { name: 'Not for me' }))
    expect(await screen.findByText('Nothing here.')).toBeOnTheScreen()
  })

  it('removes a recipe from its own list only', async () => {
    const user = userEvent.setup()
    answerLists(
      page([recipe('r-1', 'Lemon chicken')]),
      page([recipe('r-2', 'Bean stew')]),
    )
    jest.mocked(apiClient.DELETE).mockResolvedValue(apiResult(204))
    await renderWithQuery(<FavoritesScreen />)
    await user.press(await screen.findByRole('tab', { name: 'Not for me' }))

    await user.press(
      await screen.findByRole('button', { name: 'More for Bean stew' }),
    )
    await user.press(screen.getByRole('menuitem', { name: 'Remove' }))
    expect(
      await screen.findByRole('header', {
        name: 'Remove “Bean stew” from Not for me?',
      }),
    ).toBeOnTheScreen()
    await user.press(screen.getByRole('button', { name: 'Remove' }))

    expect(apiClient.DELETE).toHaveBeenCalledTimes(1)
    expect(apiClient.DELETE).toHaveBeenCalledWith(
      '/api/v1/disliked-recipes/{recipeId}',
      { params: { path: { recipeId: 'r-2' } } },
    )
  })

  it('keeps a favorite when its removal is cancelled', async () => {
    const user = userEvent.setup()
    answerLists(page([recipe('r-1', 'Lemon chicken')]), page([]))
    await renderWithQuery(<FavoritesScreen />)

    await user.press(
      await screen.findByRole('button', { name: 'More for Lemon chicken' }),
    )
    await user.press(screen.getByRole('menuitem', { name: 'Remove' }))
    await user.press(await screen.findByRole('button', { name: 'Cancel' }))

    expect(
      screen.queryByRole('header', {
        name: 'Remove “Lemon chicken” from favorites?',
      }),
    ).toBeNull()
    expect(screen.getByText('Lemon chicken')).toBeOnTheScreen()
    expect(apiClient.DELETE).not.toHaveBeenCalled()
  })

  it('removes a favorite with the favorites endpoint', async () => {
    const user = userEvent.setup()
    answerLists(page([recipe('r-1', 'Lemon chicken')]), page([]))
    jest.mocked(apiClient.DELETE).mockResolvedValue(apiResult(204))
    await renderWithQuery(<FavoritesScreen />)

    await user.press(
      await screen.findByRole('button', { name: 'More for Lemon chicken' }),
    )
    await user.press(screen.getByRole('menuitem', { name: 'Remove' }))
    expect(
      await screen.findByRole('header', {
        name: 'Remove “Lemon chicken” from favorites?',
      }),
    ).toBeOnTheScreen()
    await user.press(screen.getByRole('button', { name: 'Remove' }))

    expect(apiClient.DELETE).toHaveBeenCalledWith(
      '/api/v1/favorites/{recipeId}',
      { params: { path: { recipeId: 'r-1' } } },
    )
  })

  it('shows a failed removal and keeps the recipe', async () => {
    const user = userEvent.setup()
    answerLists(page([recipe('r-1', 'Lemon chicken')]), page([]))
    jest
      .mocked(apiClient.DELETE)
      .mockResolvedValue(apiError(500, 'INTERNAL_ERROR'))
    await renderWithQuery(<FavoritesScreen />)

    await user.press(
      await screen.findByRole('button', { name: 'More for Lemon chicken' }),
    )
    await user.press(screen.getByRole('menuitem', { name: 'Remove' }))
    expect(
      await screen.findByRole('header', {
        name: 'Remove “Lemon chicken” from favorites?',
      }),
    ).toBeOnTheScreen()
    await user.press(screen.getByRole('button', { name: 'Remove' }))

    await waitFor(() =>
      expect(screen.getByText('Lemon chicken')).toBeOnTheScreen(),
    )
    expect(
      await screen.findByText('The server had a problem. Please try again.'),
    ).toBeOnTheScreen()
  })

  it('opens a saved recipe from its card', async () => {
    const user = userEvent.setup()
    const favorites = page([recipe('r-1', 'Lemon chicken')])
    jest
      .mocked(apiClient.GET)
      .mockImplementation(async (path) =>
        path === '/api/v1/recipes/{recipeVersionId}'
          ? new Promise(() => undefined)
          : path === '/api/v1/favorites'
            ? favorites
            : page([]),
      )
    await renderWithQuery(<FavoritesScreen />)

    await user.press(
      await screen.findByRole('button', { name: /^Lemon chicken\./ }),
    )

    expect(
      await screen.findByRole('header', { name: 'Lemon chicken' }),
    ).toBeOnTheScreen()
    expect(apiClient.GET).toHaveBeenCalledWith(
      '/api/v1/recipes/{recipeVersionId}',
      { params: { path: { recipeVersionId: 'r-1-version' } } },
    )
  })

  it('loads the next page on request', async () => {
    const user = userEvent.setup()
    const favoritePages = [
      page([recipe('r-1', 'Lemon chicken')], 'next'),
      page([recipe('r-2', 'Bean stew')]),
    ]
    jest
      .mocked(apiClient.GET)
      .mockImplementation(async (path) =>
        path === '/api/v1/favorites'
          ? (favoritePages.shift() ?? page([]))
          : page([]),
      )
    await renderWithQuery(<FavoritesScreen />)

    await user.press(await screen.findByText('Show more'))

    expect(await screen.findByText('Bean stew')).toBeOnTheScreen()
    expect(apiClient.GET).toHaveBeenCalledWith('/api/v1/favorites', {
      params: { query: { cursor: 'next' } },
    })
    expect(screen.getByText('Lemon chicken')).toBeOnTheScreen()
    expect(screen.queryByText('Show more')).not.toBeOnTheScreen()
  })

  it('shows a failure with a retry for a list that cannot be loaded', async () => {
    const user = userEvent.setup()
    answerLists(apiError(500, 'INTERNAL_ERROR'), page([]))
    await renderWithQuery(<FavoritesScreen />)

    expect(
      await screen.findByText('Could not load your recipes.'),
    ).toBeOnTheScreen()

    answerLists(page([recipe('r-1', 'Lemon chicken')]), page([]))
    await user.press(screen.getByText('Try again'))

    expect(await screen.findByText('Lemon chicken')).toBeOnTheScreen()
  })
})
