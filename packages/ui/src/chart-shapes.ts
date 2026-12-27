type DrawnTone =
  | 'strong'
  | 'quiet'
  | 'guide'
  | 'grid'
  | 'end'
  | 'area'
  | 'bar'
  | 'over'
  | 'limit'
export type Drawn = { readonly d: string; readonly tone: DrawnTone }
// A line of the legend.
export type ChartKey = {
  readonly name: string
  readonly tone: Exclude<DrawnTone, 'grid' | 'end' | 'area'>
}
export type PlotSize = { readonly width: number; readonly height: number }

export const rounded = (value: number) => Math.round(value * 10) / 10

const steps = [1, 2, 5]
// The marks of an axis: whole numbers from nothing to at least the largest value.
export function ticksTo(largest: number) {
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

// One line for each mark of the axis.
export function gridOf(
  { width, height }: PlotSize,
  ticks: readonly number[],
): Drawn {
  const top = ticks.at(-1) ?? 1
  return {
    d: ticks
      .map(
        (tick) =>
          `M0 ${String(rounded(height - (tick * height) / top))}H${String(width)}`,
      )
      .join(''),
    tone: 'grid',
  }
}
