import { useState } from 'react'
import type { FieldValues } from 'react-hook-form'

import { FormTextField } from './FormTextField'
import { PasswordToggle } from './PasswordToggle'

type FormPasswordFieldProps<Values extends FieldValues> = Omit<
  Parameters<typeof FormTextField<Values>>[0],
  'secureTextEntry' | 'accessory'
>

export function FormPasswordField<Values extends FieldValues>(
  props: FormPasswordFieldProps<Values>,
) {
  const [isHidden, setIsHidden] = useState(true)

  return (
    <FormTextField
      {...props}
      secureTextEntry={isHidden}
      accessory={
        <PasswordToggle
          isHidden={isHidden}
          onToggle={() => setIsHidden((previous) => !previous)}
        />
      }
    />
  )
}
