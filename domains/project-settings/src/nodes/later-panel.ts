import { defer } from '@aster/platform'

// Most people who open the workflows do not look at the nodes.
export const nodesPanel = defer(
  async () => (await import('./panel')).NodesPanel,
)
