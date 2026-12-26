export type TrendLine = {
  readonly id: string
  readonly name: string
  // One line stands out. The others help to read it.
  readonly tone: 'strong' | 'quiet'
  // One value for each point. `undefined`: nobody knows it, or it is still to come.
  readonly values: readonly (number | undefined)[]
}
// A straight line from the first point to nothing left at a later one.
export type TrendGuide = {
  readonly name: string
  readonly from: number
  readonly until: number
}

const steps = [1, 2, 5]
// The marks of the axis: whole numbers from nothing to at least the largest value.
export function ticksFor(
  lines: readonly TrendLine[],
  guide: TrendGuide | undefined,
) {
  const known = lines.flatMap(({ values }) =>
    values.filter((value) => value !== undefined),
  )
  const largest = Math.max(1, guide?.from ?? 0, ...known)
  const parts = 4
  let power = 1
  for (;;) {
    for (const step of steps) {
      const size = step * power
      if (size * parts >= largest)
        return Array.from(
          { length: Math.max(1, Math.ceil(largest / size)) + 1 },
          (_, index) => index * size,
        )
    }
    power *= 10
  }
}

const rounded = (value: number) => Math.round(value * 10) / 10

function trendScale(
  { width, height }: { readonly width: number; readonly height: number },
  count: number,
  top: number,
) {
  // Each point stands in the middle of its column.
  const x = (index: number) => rounded(((index + 0.5) * width) / count)
  const y = (value: number) => rounded(height - (value * height) / top)
  // A value that nobody knows leaves a gap.
  function runs(values: TrendLine['values']) {
    const all: { readonly x: number; readonly y: number }[][] = [[]]
    for (const [index, value] of values.entries())
      if (value === undefined) all.push([])
      else all.at(-1)?.push({ x: x(index), y: y(value) })
    return all.filter((run) => run.length > 0)
  }
  const through = (points: readonly { x: number; y: number }[]) =>
    points
      .map(
        (point, index) =>
          (index === 0 ? 'M' : 'L') + String(point.x) + ' ' + String(point.y),
      )
      .join('')
  return {
    // One line for each mark of the axis.
    grid: (ticks: readonly number[]) =>
      ticks.map((tick) => `M0 ${String(y(tick))}H${String(width)}`).join(''),
    // A day on its own is a dot: its line has round ends.
    line: (values: TrendLine['values']) =>
      runs(values)
        .map((run) => through(run) + (run.length === 1 ? 'h0' : ''))
        .join(''),
    // The room below a line.
    area: (values: TrendLine['values']) =>
      runs(values)
        .map((run) => {
          const [first] = run
          const last = run.at(-1)
          return first && last
            ? through(run) +
                `L${String(last.x)} ${String(height)}L${String(first.x)} ${String(height)}Z`
            : ''
        })
        .join(''),
    guide: ({ from, until }: TrendGuide) =>
      through([
        { x: x(0), y: y(from) },
        { x: x(until), y: height },
      ]),
    // A dot on the last value that is known.
    end(values: TrendLine['values']) {
      const index = values.findLastIndex((value) => value !== undefined)
      const value = values.at(index)
      if (index < 0 || value === undefined) return ''
      return `M${String(x(index) - 4)} ${String(y(value))}a4 4 0 1 0 8 0a4 4 0 1 0 -8 0`
    },
  }
}

export type DrawnTrend = {
  readonly d: string
  readonly tone: TrendLine['tone'] | 'guide' | 'grid' | 'end' | 'area'
}
// Everything to draw, the lines that stand out last. Without a size there is no place yet.
export function drawTrend(
  size: { readonly width: number; readonly height: number },
  count: number,
  ticks: readonly number[],
  lines: readonly TrendLine[],
  guide: TrendGuide | undefined,
): readonly DrawnTrend[] {
  if (size.width === 0 || size.height === 0) return []
  const scale = trendScale(size, count, ticks.at(-1) ?? 1)
  return [
    { d: scale.grid(ticks), tone: 'grid' },
    ...(guide ? [{ d: scale.guide(guide), tone: 'guide' as const }] : []),
    ...lines.flatMap(({ tone, values }) => {
      const line = { d: scale.line(values), tone }
      return tone === 'quiet'
        ? [line]
        : [
            { d: scale.area(values), tone: 'area' as const },
            line,
            { d: scale.end(values), tone: 'end' as const },
          ]
    }),
  ]
}
