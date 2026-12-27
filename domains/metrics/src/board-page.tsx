import { useMessages } from '@aster/i18n/metrics'
import {
  Button,
  EmptyState,
  IconButton,
  MetricGrid,
  PageBody,
  PageHeader,
  useOpening,
  type ButtonProps,
  type ReturnFocus,
} from '@aster/ui'
import { ChartColumn } from '@aster/ui/icons'
import { useLayoutEffect, useState } from 'react'
import { BoardMenu } from './board-menu'
import { ChartCard } from './card'
import type { MetricBoard, MetricChart } from './data/api'
import { useBoard, useCharts, usePeople } from './data/queries'
import { useBoardWrites } from './data/writes'
import { EditorPart } from './editor-part'
import { Waiting } from './failure'
import { nextPosition, tiles } from './layout'
import type { BoardProps, BoardContext } from './ports'

function Charts({ page, board }: { page: BoardProps; board: MetricBoard }) {
  const { api, project, sidebarButton, all, types, renderItem, withFilter } =
    page
  const t = useMessages()
  const answer = useCharts(api, board.id)
  const people = usePeople(project.id, page.members)
  const { refresh } = useBoardWrites(api, project.id, board.id)
  const [trigger] = useState<NonNullable<ButtonProps['triggerRef']>>({
    current: null,
  })
  const { now, start } = useOpening<{ position: number; chart?: MetricChart }>()
  const rows = answer.state === 'ready' ? tiles(answer.value) : []
  const context: BoardContext = {
    api,
    board,
    all,
    renderItem,
    withFilter,
    names: {
      projectId: project.id,
      projectName: project.name,
      types,
      members: people.state === 'ready' ? people.value : [],
    },
  }
  function edit(chart: MetricChart, focus: ReturnFocus) {
    start({ position: 0, chart }, focus)
  }
  function contents() {
    if (answer.state !== 'ready')
      return (
        <Waiting
          retry={answer.state === 'failed' ? answer.onRetry : undefined}
        />
      )
    if (!rows.length)
      return <EmptyState level={2} title={t('mbNoCharts')} icon="ChartColumn" />
    return (
      <PageBody>
        <MetricGrid>
          {rows.map((tile, index) => (
            <ChartCard
              key={tile.chart.id}
              context={context}
              tile={tile}
              edit={edit}
              rows={rows}
              index={index}
            />
          ))}
        </MetricGrid>
      </PageBody>
    )
  }
  return (
    <>
      <PageHeader
        title={board.name}
        mark={<ChartColumn />}
        sidebarButton={sidebarButton}
        actions={
          <>
            <Button variant="ghost" onClick={all.onFollow}>
              {t('mbAll')}
            </Button>
            <IconButton
              icon="RefreshCw"
              label={t('mbRefresh')}
              onClick={refresh}
            />
            {board.canEdit && answer.state === 'ready' && (
              <Button
                triggerRef={trigger}
                onClick={() => {
                  start({ position: nextPosition(rows) }, trigger)
                }}
              >
                {t('mcNew')}
              </Button>
            )}
            {(board.canEdit || board.canDelete) && (
              <BoardMenu
                api={api}
                projectId={project.id}
                board={board}
                onRemoved={all.onFollow}
              />
            )}
          </>
        }
      />
      {contents()}
      {board.canEdit && now && (
        <EditorPart>
          {(EditChart) => (
            <EditChart
              key={now.number}
              context={context}
              opening={now}
              position={now.value.position}
              chart={now.value.chart}
            />
          )}
        </EditorPart>
      )}
    </>
  )
}

export function BoardPage(page: BoardProps) {
  const { api, project, boardId, onTitle } = page
  const t = useMessages()
  const answer = useBoard(api, boardId)
  const board = answer.state === 'ready' ? answer.value : null
  const matched =
    board !== null &&
    board.projectId === project.id &&
    board.spaceId === project.spaceId
  const title = matched ? board.name : t('mbAll')
  useLayoutEffect(() => {
    onTitle(title)
  }, [onTitle, title])
  if (matched) return <Charts board={board} page={page} />
  return (
    <>
      <PageHeader sidebarButton={page.sidebarButton} title={title} />
      {answer.state === 'ready' ? (
        <EmptyState
          level={2}
          icon="CircleAlert"
          title={t('placeGone')}
          description={t('placeGoneDetail')}
          link={{ to: page.all, label: t('mbAll') }}
        />
      ) : (
        <Waiting
          retry={answer.state === 'failed' ? answer.onRetry : undefined}
        />
      )}
    </>
  )
}
