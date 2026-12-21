import { ApiProperty } from '@nestjs/swagger'

export class CatalogImageDto {
  @ApiProperty({
    description:
      'Public URL of an immutable WebP picture; illustrative, not a photograph',
  })
  url: string
  @ApiProperty() width: number
  @ApiProperty() height: number
}
