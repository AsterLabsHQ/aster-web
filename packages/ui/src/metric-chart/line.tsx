import { Cartesian } from './cartesian'
import type { Plot } from './model'
import { connected, type Draw } from './shapes'

const draw: Draw = (data) => connected(data, false)

export function Line({ plot }: { plot: Plot }) {
  return <Cartesian plot={plot} draw={draw} />
}
