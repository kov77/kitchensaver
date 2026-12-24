import type { RequestTiming } from '@/api/types'

import { SCENARIO, SCENARIO_TIMEOUT_MS } from './constants'
import {
  finishScenario,
  noteScenarioRequest,
  type ScenarioTiming,
  startScenario,
  summarizeScenarioTimings,
} from './scenarioTimings'

function request(changes: Partial<RequestTiming>): RequestTiming {
  return {
    method: 'GET',
    schemaPath: '/api/v1/plans/{id}',
    status: 200,
    totalMs: 100,
    tokenMs: 3,
    clientRequestId: 'client-request-1',
    ...changes,
  }
}

function sample(changes: Partial<ScenarioTiming>): ScenarioTiming {
  return {
    scenario: SCENARIO.PLAN_OPEN,
    entry: 'warm',
    totalMs: 100,
    renderMs: 10,
    requests: 1,
    failures: 0,
    tokenMs: 2,
    ...changes,
  }
}

function fakeClock() {
  let currentMs = 0
  const clock = jest
    .spyOn(performance, 'now')
    .mockImplementation(() => currentMs)
  return {
    advance: (ms: number) => {
      currentMs += ms
    },
    restore: () => clock.mockRestore(),
  }
}

function captureScenarioLines() {
  const info = jest.spyOn(console, 'info').mockImplementation(() => {})
  return {
    lines: () =>
      info.mock.calls
        .map(([line]) => String(line))
        .filter((line) => line.startsWith('[scenario]')),
    restore: () => info.mockRestore(),
  }
}

describe('summarizeScenarioTimings', () => {
  it('keeps cold and warm entries of a scenario apart and counts runs with a failed request', () => {
    const summaries = summarizeScenarioTimings([
      sample({ entry: 'cold', totalMs: 900, requests: 3 }),
      sample({ totalMs: 100 }),
      sample({ totalMs: 300, failures: 1, requests: 2 }),
      sample({ totalMs: 200, renderMs: 40 }),
      sample({ scenario: SCENARIO.MENU_SAVE, totalMs: 50 }),
    ])

    expect(summaries).toEqual([
      {
        scenario: SCENARIO.PLAN_OPEN,
        entry: 'cold',
        count: 1,
        failed: 0,
        p50Ms: 900,
        p95Ms: 900,
        renderP95Ms: 10,
        requestsP50: 3,
        requestsMax: 3,
      },
      {
        scenario: SCENARIO.PLAN_OPEN,
        entry: 'warm',
        count: 3,
        failed: 1,
        p50Ms: 200,
        p95Ms: 300,
        renderP95Ms: 40,
        requestsP50: 1,
        requestsMax: 2,
      },
      {
        scenario: SCENARIO.MENU_SAVE,
        entry: 'warm',
        count: 1,
        failed: 0,
        p50Ms: 50,
        p95Ms: 50,
        renderP95Ms: 10,
        requestsP50: 1,
        requestsMax: 1,
      },
    ])
  })

  it('gives nothing for no scenarios', () => {
    expect(summarizeScenarioTimings([])).toEqual([])
  })
})

describe('scenario marks', () => {
  it('measures from the tap to the ready frame with the requests in between, cold first and warm after', () => {
    const clock = fakeClock()
    const output = captureScenarioLines()

    for (const totalMs of [400, 150]) {
      startScenario(SCENARIO.MENU_GENERATE)
      clock.advance(totalMs - 30)
      noteScenarioRequest(request({ status: 201, tokenMs: 4 }))
      noteScenarioRequest(request({ status: 429, tokenMs: 1 }))
      clock.advance(30)
      finishScenario(SCENARIO.MENU_GENERATE)
    }

    expect(output.lines()).toEqual([
      '[scenario] menu-generate cold dev 400ms render=30ms requests=2 failed=1 token=5ms',
      '[scenario] menu-generate warm dev 150ms render=30ms requests=2 failed=1 token=5ms',
    ])
    output.restore()
    clock.restore()
  })

  it('drops an unfinished scenario when another one starts', () => {
    const clock = fakeClock()
    const output = captureScenarioLines()

    startScenario(SCENARIO.PLAN_OPEN)
    clock.advance(100)
    startScenario(SCENARIO.MENU_SAVE)
    clock.advance(200)
    finishScenario(SCENARIO.PLAN_OPEN)
    finishScenario(SCENARIO.MENU_SAVE)

    expect(output.lines()).toEqual([
      '[scenario] menu-save cold dev 200ms render=200ms requests=0 failed=0 token=0ms',
    ])
    output.restore()
    clock.restore()
  })

  it('records nothing for a ready frame without a tap or after the time limit', () => {
    const clock = fakeClock()
    const output = captureScenarioLines()

    finishScenario(SCENARIO.PERSON_OPEN)
    startScenario(SCENARIO.PERSON_OPEN)
    clock.advance(SCENARIO_TIMEOUT_MS + 1)
    finishScenario(SCENARIO.PERSON_OPEN)
    finishScenario(SCENARIO.PERSON_OPEN)

    expect(output.lines()).toEqual([])
    output.restore()
    clock.restore()
  })
})
