import { Param, type PipeTransform } from '@nestjs/common'

import { FOOD_KEY_PATTERN } from '../catalog/constants.js'
import { FOOD_KEY_MAX_LENGTH } from './constants.js'
import { foodNotFound } from './product-confirmations.errors.js'

class FoodKeyPipe implements PipeTransform<string, string> {
  transform(value: string) {
    if (value.length > FOOD_KEY_MAX_LENGTH || !FOOD_KEY_PATTERN.test(value)) {
      throw foodNotFound()
    }
    return value
  }
}

export const FoodKey = () => Param('foodKey', new FoodKeyPipe())
