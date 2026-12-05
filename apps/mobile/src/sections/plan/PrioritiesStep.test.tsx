import { render, screen, userEvent } from '@testing-library/react-native'

import { DEFAULT_MODES } from './constants'
import { PrioritiesStep } from './PrioritiesStep'

async function renderStep({
  participantCount = 1,
  initialModes = DEFAULT_MODES,
  errorMessage = null as string | null,
} = {}) {
  const onGenerate = jest.fn()
  const onBack = jest.fn()
  await render(
    <PrioritiesStep
      participantCount={participantCount}
      initialModes={initialModes}
      isGenerating={false}
      errorMessage={errorMessage}
      onGenerate={onGenerate}
      onBack={onBack}
    />,
  )
  return { onGenerate, onBack, user: userEvent.setup() }
}

describe('PrioritiesStep', () => {
  it('saves every mode off when nothing is chosen', async () => {
    const { onGenerate, user } = await renderStep()

    await user.press(screen.getByRole('button', { name: 'Generate options' }))

    expect(screen.getByText('Step 3 of 3')).toBeTruthy()
    expect(onGenerate).toHaveBeenCalledWith(DEFAULT_MODES)
  })

  it('saves the chosen modes', async () => {
    const { onGenerate, user } = await renderStep()

    await user.press(screen.getByRole('radio', { name: '30 min' }))
    await user.press(screen.getByRole('radio', { name: 'Medium' }))
    await user.press(screen.getByRole('radio', { name: 'Strict' }))
    await user.press(screen.getByRole('checkbox', { name: 'Macro fit' }))
    await user.press(screen.getByRole('checkbox', { name: 'Variety' }))
    await user.press(screen.getByRole('checkbox', { name: 'Prep ahead' }))
    await user.press(screen.getByRole('button', { name: 'Generate options' }))

    expect(onGenerate).toHaveBeenCalledWith({
      maxCookingMinutes: 30,
      budgetTier: 'MEDIUM',
      pantryMode: 'STRICT',
      macroFit: true,
      variety: true,
      prepAhead: true,
    })
  })

  it('clears a single choice when it is pressed again', async () => {
    const { onGenerate, user } = await renderStep()

    await user.press(screen.getByRole('radio', { name: '15 min' }))
    await user.press(screen.getByRole('radio', { name: '15 min' }))
    await user.press(screen.getByRole('button', { name: 'Generate options' }))

    expect(onGenerate).toHaveBeenCalledWith(
      expect.objectContaining({ maxCookingMinutes: null }),
    )
  })

  it('switches between the options of one choice', async () => {
    const { onGenerate, user } = await renderStep()

    await user.press(screen.getByRole('radio', { name: 'Strict' }))
    await user.press(screen.getByRole('radio', { name: 'Flexible' }))
    await user.press(screen.getByRole('button', { name: 'Generate options' }))

    expect(onGenerate).toHaveBeenCalledWith(
      expect.objectContaining({ pantryMode: 'FLEXIBLE' }),
    )
  })

  it('offers macro fit only when someone is eating', async () => {
    await renderStep({ participantCount: 0 })

    expect(screen.queryByRole('checkbox', { name: 'Macro fit' })).toBeNull()
    expect(
      screen.getByText('Macro fit needs at least one person.'),
    ).toBeTruthy()
  })

  it('starts from the modes chosen earlier', async () => {
    await renderStep({
      initialModes: { ...DEFAULT_MODES, variety: true, budgetTier: 'LOW' },
    })

    expect(
      screen.getByRole('checkbox', { name: 'Variety' }).props
        .accessibilityState,
    ).toMatchObject({ checked: true })
    expect(
      screen.getByRole('radio', { name: 'Low' }).props.accessibilityState,
    ).toMatchObject({ checked: true })
  })

  it('shows the error of a failed save and goes back with the modes', async () => {
    const { onBack, user } = await renderStep({ errorMessage: 'Server down' })

    await user.press(screen.getByRole('checkbox', { name: 'Variety' }))
    await user.press(screen.getByRole('button', { name: 'Back' }))

    expect(screen.getByText('Server down')).toBeTruthy()
    expect(onBack).toHaveBeenCalledWith({ ...DEFAULT_MODES, variety: true })
  })
})
