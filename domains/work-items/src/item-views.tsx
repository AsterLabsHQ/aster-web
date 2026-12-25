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
import type { WorkItemsSource } from './types'
import type { Saves } from './use-saves'
import { useViewLabels } from './view-labels'
import { views } from './view-list'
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

// The items of one type in each view that fits them, with one query for all.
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
  const { query, schema, today, calendar, onCreate } = source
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
  const offered = views.filter(({ fits }) => fits(context))
  const shown = offered.find(({ id }) => id === source.view) ?? offered[0]
  const current = shown?.id ?? source.view
  return (
    <Tabs
      value={current}
      onValueChange={(next) => {
        const view = offered.find(({ id }) => id === next)
        if (view) source.onViewChange(view.id)
      }}
    >
      <PageHeader
        title={title}
        mark={mark}
        sidebarButton={sidebarButton}
        tabs={
          <TabList label={t('tabsViewList')}>
            {offered.map(({ id, name }) => (
              <Tab key={id} value={id}>
                {t(name)}
              </Tab>
            ))}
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
      <TabPanel value={current} focusable={false}>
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
          {notice ?? shown?.render(context)}
        </ViewFrame>
      </TabPanel>
    </Tabs>
  )
}
