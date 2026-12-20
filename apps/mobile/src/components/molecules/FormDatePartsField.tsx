import {
  useController,
  type Control,
  type FieldPathByValue,
  type FieldValues,
} from 'react-hook-form'

import type { DateParts } from '@/utils/types'

import { DatePartsField } from './DatePartsField'

type DatePartsFieldProps = Parameters<typeof DatePartsField>[0]

type FormDatePartsFieldProps<Values extends FieldValues> = Omit<
  DatePartsFieldProps,
  'value' | 'onChange' | 'errorMessage'
> & {
  control: Control<Values>
  name: FieldPathByValue<Values, DateParts>
}

export function FormDatePartsField<Values extends FieldValues>({
  control,
  name,
  ...fieldProps
}: FormDatePartsFieldProps<Values>) {
  const {
    field: { value, onChange },
    fieldState: { error },
  } = useController({ control, name })

  return (
    <DatePartsField
      {...fieldProps}
      value={value}
      onChange={onChange}
      errorMessage={error?.message}
    />
  )
}
