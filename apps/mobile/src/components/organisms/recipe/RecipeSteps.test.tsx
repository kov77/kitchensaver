import {
  fireEvent,
  render,
  screen,
  userEvent,
} from '@testing-library/react-native'
import { Image } from 'expo-image'

import type { RecipeStep } from '@/core/types'

import { RecipeSteps } from './RecipeSteps'

const ONION_PHOTO = {
  url: 'https://images.example.test/catalog/v1/techniques/onion-dice/a-480.webp',
  width: 480,
  height: 360,
}

const GARLIC_PHOTO = {
  url: 'https://images.example.test/catalog/v1/techniques/garlic-mince/b-480.webp',
  width: 480,
  height: 360,
}

const HIDDEN_PAGES = { includeHiddenElements: true }

function stepOf(n: number, text: string, images: RecipeStep['images']) {
  return {
    images,
    n,
    phase: 'PREP',
    attended: true,
    durationMinutes: 5,
    text,
    ingredientIds: [],
  } satisfies RecipeStep
}

const STEPS = [
  stepOf(1, 'Dice the onion.', [ONION_PHOTO]),
  stepOf(2, 'Mince the garlic.', [GARLIC_PHOTO]),
  stepOf(3, 'Wash the board.', []),
]

beforeEach(() => {
  jest.spyOn(Image, 'prefetch').mockResolvedValue(true)
})

afterEach(() => {
  jest.restoreAllMocks()
})

describe('RecipeSteps', () => {
  it('shows the photo instead of the icon and loads only the visible step', async () => {
    await render(<RecipeSteps steps={STEPS} ingredients={[]} />)

    expect(screen.getByTestId('catalog-image').props.source).toEqual([
      { uri: ONION_PHOTO.url, width: 480, height: 360 },
    ])
    expect(screen.getAllByTestId('catalog-image', HIDDEN_PAGES)).toHaveLength(1)
    expect(screen.getByTestId('catalog-image').props.contentFit).toBe('contain')
    expect(
      screen.getAllByTestId('catalog-image-placeholder', HIDDEN_PAGES),
    ).toHaveLength(1)
    expect(screen.getAllByTestId('illustration', HIDDEN_PAGES)).toHaveLength(1)
    expect(Image.prefetch).toHaveBeenCalledTimes(1)
    expect(Image.prefetch).toHaveBeenCalledWith(
      [GARLIC_PHOTO.url],
      'memory-disk',
    )
  })

  it('moves the photo and the prefetch along with the visible step', async () => {
    await render(<RecipeSteps steps={STEPS} ingredients={[]} />)

    await userEvent
      .setup()
      .press(screen.getByRole('button', { name: 'Next step' }))

    expect(screen.getByText('Step 2 of 3')).toBeOnTheScreen()
    expect(screen.getByTestId('catalog-image').props.source).toEqual([
      { uri: GARLIC_PHOTO.url, width: 480, height: 360 },
    ])
    expect(Image.prefetch).toHaveBeenCalledTimes(1)
  })

  it('falls back to the step icon when the photo cannot be loaded', async () => {
    await render(<RecipeSteps steps={STEPS} ingredients={[]} />)

    await fireEvent(screen.getByTestId('catalog-image'), 'error', {
      nativeEvent: { error: 'Network request failed' },
    })

    expect(screen.queryByTestId('catalog-image')).not.toBeOnTheScreen()
    expect(screen.getAllByTestId('illustration', HIDDEN_PAGES)).toHaveLength(2)
    expect(screen.getByText('Dice the onion.')).toBeOnTheScreen()
  })

  it('fits the step list to the height of the visible step', async () => {
    await render(<RecipeSteps steps={STEPS} ingredients={[]} />)
    const pages = screen.getByTestId('recipe-steps')
    const [onionPage, garlicPage] = screen.getAllByTestId(
      'recipe-step',
      HIDDEN_PAGES,
    )
    if (!onionPage || !garlicPage) throw new Error('The steps are not shown')

    await fireEvent(onionPage, 'layout', {
      nativeEvent: { layout: { width: 320, height: 420 } },
    })
    await fireEvent(garlicPage, 'layout', {
      nativeEvent: { layout: { width: 320, height: 180 } },
    })
    expect(pages).toHaveStyle({ height: 420 })

    await userEvent
      .setup()
      .press(screen.getByRole('button', { name: 'Next step' }))
    expect(pages).toHaveStyle({ height: 180 })
  })

  it('keeps the icons when the recipe has no photos', async () => {
    await render(
      <RecipeSteps steps={[stepOf(1, 'Stir.', [])]} ingredients={[]} />,
    )

    expect(screen.queryByTestId('catalog-image')).not.toBeOnTheScreen()
    expect(screen.getAllByTestId('illustration', HIDDEN_PAGES)).toHaveLength(1)
    expect(Image.prefetch).not.toHaveBeenCalled()
  })
})
