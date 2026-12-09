import { existsSync, readFileSync } from 'node:fs'
import { relative, resolve } from 'node:path'

const PACKAGES = [
  { name: 'packages/nutrition', directory: 'packages/nutrition' },
  { name: 'apps/api', directory: 'apps/api' },
]

function percentage({ covered, total }) {
  return total === 0 ? '100.0' : ((covered / total) * 100).toFixed(1)
}

function areaOf(file, sourceDirectory) {
  const [first, second] = relative(sourceDirectory, file).split('/')
  return second === undefined ? '(root files)' : first
}

function summarize(directory) {
  const summaryPath = resolve(directory, 'coverage/coverage-summary.json')
  if (!existsSync(summaryPath)) return null
  const { total, ...files } = JSON.parse(readFileSync(summaryPath, 'utf8'))
  const areas = new Map()
  for (const [file, { lines, branches }] of Object.entries(files)) {
    const area = areaOf(file, resolve(directory, 'src'))
    const current = areas.get(area) ?? {
      lines: { covered: 0, total: 0 },
      branches: { covered: 0, total: 0 },
    }
    current.lines.covered += lines.covered
    current.lines.total += lines.total
    current.branches.covered += branches.covered
    current.branches.total += branches.total
    areas.set(area, current)
  }
  return { total, areas }
}

const output = ['## Coverage', '']
for (const { name, directory } of PACKAGES) {
  const summary = summarize(directory)
  if (summary === null) continue
  output.push(
    `### ${name}`,
    '',
    '| Area | Lines % | Branches % |',
    '| --- | ---: | ---: |',
    `| **total** | ${summary.total.lines.pct} | ${summary.total.branches.pct} |`,
  )
  for (const [area, { lines, branches }] of [...summary.areas].sort(
    ([first], [second]) => first.localeCompare(second),
  )) {
    output.push(`| ${area} | ${percentage(lines)} | ${percentage(branches)} |`)
  }
  output.push('')
}
console.log(output.join('\n'))
