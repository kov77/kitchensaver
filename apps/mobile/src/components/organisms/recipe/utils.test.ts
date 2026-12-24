import { photosToShow } from './utils'

const PHOTO = {
  url: 'https://images.example.test/catalog/v1/techniques/onion-dice/a-480.webp',
  width: 480,
  height: 360,
}

describe('photosToShow', () => {
  it('shows the photos of a step that loaded or has not loaded yet', () => {
    expect(photosToShow({ images: [PHOTO] }, new Set())).toEqual([PHOTO])
  })

  it('falls back to the icon once the photo of the step failed to load', () => {
    expect(photosToShow({ images: [PHOTO] }, new Set([PHOTO.url]))).toEqual([])
  })

  it('shows nothing for a step without a photo', () => {
    expect(photosToShow({ images: [] }, new Set())).toEqual([])
  })
})
