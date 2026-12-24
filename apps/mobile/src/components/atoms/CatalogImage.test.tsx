import { render, screen } from '@testing-library/react-native'

import { CatalogImage } from './CatalogImage'

const IMAGE = {
  url: 'https://images.example.test/catalog/v1/recipes/soup/2/a-288.webp',
  width: 288,
  height: 288,
}

describe('CatalogImage', () => {
  it('shows the picture from its address, cached on the device and hidden from the screen reader', async () => {
    await render(<CatalogImage images={[IMAGE]} size="dish" />)

    const image = screen.getByTestId('catalog-image')
    expect(image.props.source).toEqual([
      { uri: IMAGE.url, width: 288, height: 288 },
    ])
    expect(image.props.recyclingKey).toBe(IMAGE.url)
    expect(image.props.cachePolicy).toBe('memory-disk')
    expect(image.props.accessible).toBe(false)
    expect(screen.queryByTestId('catalog-image-placeholder')).toBeNull()
  })

  it('fits a step picture whole into its frame so a square dish photo is not cropped', async () => {
    await render(<CatalogImage images={[IMAGE]} size="step" />)

    expect(screen.getByTestId('catalog-image').props.contentFit).toBe('contain')
  })

  it('keeps the same space when there is no picture', async () => {
    await render(<CatalogImage images={[]} size="food" />)

    expect(screen.getByTestId('catalog-image-placeholder')).toBeTruthy()
    expect(screen.queryByTestId('catalog-image')).toBeNull()
  })
})
