import { Param, type PipeTransform } from '@nestjs/common'

import { foodNotFound } from './catalog.errors.js'
import { FOOD_KEY_MAX_LENGTH, FOOD_KEY_PATTERN } from './constants.js'

class FoodKeyPipe implements PipeTransform<string, string> {
  transform(value: string) {
    if (value.length > FOOD_KEY_MAX_LENGTH || !FOOD_KEY_PATTERN.test(value)) {
      throw foodNotFound()
    }
    return value
  }
}

export const FoodKey = () => Param('foodKey', new FoodKeyPipe())
