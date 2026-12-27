import type { CancellationSignal } from '@aster/platform'
import type { DetailDrawerProps, NavTarget } from '@aster/ui'
import type { ReactNode } from 'react'
import type { MetricsApi, MetricBoard } from './data/api'
import type { MetricFilterTools } from './editor/dialog'
import type { MetricNames } from './editor/names'

export type PageProps = {
  readonly api: MetricsApi
  readonly sidebarButton?: ReactNode
  readonly project: { id: string; name: string; spaceId: string }
  readonly onTitle: (title: string) => void
}
export type BoardProps = PageProps & {
  readonly boardId: string
  readonly all: NavTarget
  readonly members: (
    projectId: string,
    signal: CancellationSignal,
  ) => Promise<MetricNames['members']>
  readonly types: MetricNames['types']
  readonly withFilter: (
    render: (tools: MetricFilterTools) => ReactNode,
  ) => ReactNode
  readonly renderItem: (
    opened: Pick<DetailDrawerProps, 'returnFocus' | 'focusRequest' | 'open'> & {
      place: { projectId: string; recordId: string }
      onClose: () => void
      onChanged: () => void
    },
  ) => ReactNode
}
export type BoardContext = Pick<
  BoardProps,
  'api' | 'all' | 'renderItem' | 'withFilter'
> & {
  names: MetricNames
  board: MetricBoard
}
