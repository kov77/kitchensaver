import { screen, userEvent, waitFor } from '@testing-library/react-native'

import { apiClient } from '@/api/apiClient'
import { apiResult } from '@/test-utils/apiResult'
import { renderWithQuery } from '@/test-utils/renderWithQuery'

import { FavoriteButton } from './FavoriteButton'

jest.mock('@/api/apiClient', () => ({
  apiClient: { GET: jest.fn(), POST: jest.fn(), DELETE: jest.fn() },
}))

function answerFavorites(recipeIds: string[]) {
  jest.mocked(apiClient.GET).mockResolvedValue(apiResult(200, { recipeIds }))
}

beforeEach(() => {
  jest.clearAllMocks()
})

describe('FavoriteButton', () => {
  it('adds a recipe that is not a favorite yet', async () => {
    answerFavorites([])
    jest.mocked(apiClient.POST).mockResolvedValue(apiResult(200, {}))
    await renderWithQuery(<FavoriteButton recipeId="recipe-1" title="Soup" />)
    const button = screen.getByRole('button', {
      name: 'Add Soup to favorites',
    })
    await waitFor(() => expect(button).toBeEnabled())

    await userEvent.setup().press(button)

    expect(apiClient.POST).toHaveBeenCalledWith('/api/v1/favorites', {
      body: { recipeId: 'recipe-1' },
    })
  })

  it('removes a favorite and shows the new state after the list is read again', async () => {
    answerFavorites(['recipe-1'])
    jest.mocked(apiClient.DELETE).mockResolvedValue(apiResult(204))
    await renderWithQuery(<FavoriteButton recipeId="recipe-1" title="Soup" />)
    const button = await screen.findByRole('button', {
      name: 'Remove Soup from favorites',
    })
    answerFavorites([])

    await userEvent.setup().press(button)

    expect(apiClient.DELETE).toHaveBeenCalledWith(
      '/api/v1/favorites/{recipeId}',
      { params: { path: { recipeId: 'recipe-1' } } },
    )
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: 'Add Soup to favorites' }),
      ).toBeTruthy(),
    )
  })
})
