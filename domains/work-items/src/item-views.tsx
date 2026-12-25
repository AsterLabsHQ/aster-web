import { useMessages } from '@aster/i18n/work-items'
import {
  Button,
  PageHeader,
  Tab,
  TabList,
  TabPanel,
  Tabs,
  ViewFrame,
  type useListFocus,
} from '@aster/ui'
import { ViewToolbar } from '@aster/view-query'
import { useState, type ReactNode } from 'react'
import { useDateLabels } from './dates'
import { useViewFields } from './fields/query'
import { boardView, ganttView, tableView } from './lazy-views'
import { PartLoader } from './part-loader'
import type { WorkItemsSource } from './types'
import type { Saves } from './use-saves'
import { useViewLabels } from './view-labels'
import type { ChartLook } from './view-props'

export type ItemViewsProps = {
  readonly title: string
  readonly mark: ReactNode
  readonly sidebarButton?: ReactNode
  readonly source: Omit<WorkItemsSource, 'detail' | 'onOpen' | 'onChange'>
  readonly saves: Saves
  readonly opened: string | undefined
  readonly onOpen: (id: string) => void
  readonly focusRef: ReturnType<typeof useListFocus>['attach']
  // Stands in for the items while there are none to show.
  readonly notice?: ReactNode
}

// The items of one type as a table, a Gantt chart or a board, with one query for all.
export function ItemViews({
  title,
  mark,
  sidebarButton,
  source,
  saves,
  opened,
  onOpen,
  focusRef,
  notice,
}: ItemViewsProps) {
  const { query, schema, today, calendar, board, onCreate } = source
  const planned = schema.roles.schedule !== undefined
  const possible = {
    table: true,
    gantt: planned,
    board: board !== undefined,
  }
  const view = possible[source.view] ? source.view : 'table'
  const t = useMessages()
  const fields = useViewFields(schema)
  const dates = useDateLabels(source.locale)
  const [chart, setChart] = useState<ChartLook>({
    scale: 'day',
    period: undefined,
    barColor: 'type',
  })
  const context = {
    ...source,
    saves,
    opened,
    onOpen,
    focusRef,
    chart,
    onChartChange: (change: Partial<ChartLook>) => {
      setChart((current) => ({ ...current, ...change }))
    },
  }
  function content() {
    if (notice !== undefined) return notice
    if (view === 'board' && board)
      return <PartLoader part={boardView} context={{ ...context, board }} />
    return (
      <PartLoader
        key={view}
        part={view === 'gantt' ? ganttView : tableView}
        context={context}
      />
    )
  }
  return (
    <Tabs
      value={view}
      onValueChange={(next) => {
        if (next === 'table' || next === 'gantt' || next === 'board')
          source.onViewChange(next)
      }}
    >
      <PageHeader
        title={title}
        mark={mark}
        sidebarButton={sidebarButton}
        tabs={
          <TabList label={t('tabsViewList')}>
            <Tab value="table">{t('tabTable')}</Tab>
            {planned && <Tab value="gantt">{t('itemsGantt')}</Tab>}
            {board && <Tab value="board">{t('tabBoard')}</Tab>}
          </TabList>
        }
        actions={
          onCreate && (
            <Button
              size="sm"
              variant="primary"
              icon="Plus"
              onClick={(event) => {
                onCreate({}, { current: event.currentTarget })
              }}
            >
              {t('itemsNew')}
            </Button>
          )
        }
      />
      <TabPanel value={view} focusable={false}>
        <ViewFrame
          fill
          toolbar={
            <ViewToolbar
              label={t('viewToolbar')}
              fields={fields}
              query={query}
              onQueryChange={source.onQueryChange}
              labels={useViewLabels()}
              dates={{ ...dates, today, calendar }}
              maxConditions={20}
              busy={source.busy}
              trailing={
                source.onRetry && (
                  <Button
                    size="sm"
                    variant="ghost"
                    icon="RefreshCw"
                    onClick={source.onRetry}
                  >
                    {t('recordEarlierFailed')}
                  </Button>
                )
              }
            />
          }
        >
          {content()}
        </ViewFrame>
      </TabPanel>
    </Tabs>
  )
}
