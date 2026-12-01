import type { RecipeRecord } from './recipe-record.schema.js'

export const BURNER = 'burner'

export interface RecipeSchedule {
  activeMinutes: number
  unattendedMinutes: number
  totalMinutes: number
  maxBurnerConcurrency: number
  starts: Record<string, number>
  ends: Record<string, number>
}

type Step = RecipeRecord['steps'][number]

function endOfDependencies(step: Step, ends: Record<string, number>) {
  return Math.max(0, ...step.after.map((id) => ends[id] ?? 0))
}

function maxConcurrency(
  steps: readonly Step[],
  starts: Record<string, number>,
  ends: Record<string, number>,
) {
  const events = steps
    .filter(({ uses }) => uses.includes(BURNER))
    .flatMap(({ id }) => [
      [starts[id] ?? 0, 1],
      [ends[id] ?? 0, -1],
    ])
    .sort(([firstTime, firstDelta], [secondTime, secondDelta]) =>
      firstTime === secondTime
        ? (firstDelta ?? 0) - (secondDelta ?? 0)
        : (firstTime ?? 0) - (secondTime ?? 0),
    )
  let current = 0
  let highest = 0
  for (const [, delta] of events) {
    current += delta ?? 0
    highest = Math.max(highest, current)
  }
  return highest
}

export function scheduleSteps(steps: readonly Step[]): RecipeSchedule {
  const ordered = [...steps].sort((first, second) => first.n - second.n)
  const starts: Record<string, number> = {}
  const ends: Record<string, number> = {}
  let attendedClock = 0
  for (const step of ordered) {
    const dependencies = endOfDependencies(step, ends)
    const begin = step.attended
      ? Math.max(attendedClock, dependencies)
      : dependencies
    starts[step.id] = begin
    ends[step.id] = begin + step.durationMinutes
    if (step.attended) attendedClock = ends[step.id] ?? attendedClock
  }
  const sumOf = (attended: boolean) =>
    ordered
      .filter((step) => step.attended === attended)
      .reduce((sum, { durationMinutes }) => sum + durationMinutes, 0)
  return {
    activeMinutes: sumOf(true),
    unattendedMinutes: sumOf(false),
    totalMinutes: Math.max(0, ...Object.values(ends)),
    maxBurnerConcurrency: maxConcurrency(ordered, starts, ends),
    starts,
    ends,
  }
}
