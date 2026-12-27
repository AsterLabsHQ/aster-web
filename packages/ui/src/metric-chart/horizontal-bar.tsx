import { Cartesian } from './cartesian'
import type { Plot } from './model'
import { groupedBars, type Draw } from './shapes'

const draw: Draw = (data) => groupedBars(data, true)

export function HorizontalBar({ plot }: { plot: Plot }) {
  return <Cartesian plot={plot} draw={draw} horizontal />
}
