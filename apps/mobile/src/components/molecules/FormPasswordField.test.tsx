import { render, screen, userEvent } from '@testing-library/react-native'
import { useForm } from 'react-hook-form'

import { SUBMIT_LABEL, SubmitButton } from '@/test-utils/SubmitButton'

import { FormPasswordField } from './FormPasswordField'

const onSubmit = jest.fn()

function Harness() {
  const { control, handleSubmit } = useForm<{ password: string }>({
    defaultValues: { password: '' },
  })

  return (
    <>
      <FormPasswordField control={control} name="password" label="Password" />
      <SubmitButton
        onPress={() => void handleSubmit((values) => onSubmit(values))()}
      />
    </>
  )
}

describe('FormPasswordField', () => {
  it('hides the password until asked, then hides it again', async () => {
    await render(<Harness />)
    const user = userEvent.setup()

    expect(screen.getByLabelText('Password').props.secureTextEntry).toBe(true)

    await user.press(screen.getByRole('button', { name: 'Show password' }))
    expect(screen.getByLabelText('Password').props.secureTextEntry).toBe(false)

    await user.press(screen.getByRole('button', { name: 'Hide password' }))
    expect(screen.getByLabelText('Password').props.secureTextEntry).toBe(true)
  })

  it('sends what was typed with the form', async () => {
    await render(<Harness />)
    const user = userEvent.setup()

    await user.type(screen.getByLabelText('Password'), 'secret-123')
    await user.press(screen.getByRole('button', { name: SUBMIT_LABEL }))

    expect(onSubmit).toHaveBeenCalledWith({ password: 'secret-123' })
  })
})
