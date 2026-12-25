import { useMessages } from '@aster/i18n/work-items'
import {
  Button,
  PageHeader,
  Tab,
  TabList,
  TabPanel,
  Tabs,
  TypeIcon,
  ViewFrame,
  useListFocus,
} from '@aster/ui'
import { ViewToolbar } from '@aster/view-query'
import { useState } from 'react'
import { useDateLabels } from './dates'
import { WorkItemDrawer } from './drawer'
import { useViewFields } from './fields/query'
import { viewPart } from './lazy-views'
import { PartLoader } from './part-loader'
import type { WorkItemsPageProps } from './types'
import { useSaves } from './use-saves'
import { useViewLabels } from './view-labels'
import type { ChartLook } from './view-props'

export function WorkItemsPage({
  title,
  type,
  space,
  sidebarButton,
  source,
}: WorkItemsPageProps) {
  const { query, detail, schema, today, calendar } = source
  const planned = schema.roles.schedule !== undefined
  const view = source.view === 'gantt' && !planned ? 'table' : source.view
  const t = useMessages()
  const fields = useViewFields(schema)
  const dates = useDateLabels(source.locale)
  const focus = useListFocus()
  const saves = useSaves(source.onChange)
  const [focusRequest, setFocusRequest] = useState<object>()
  const [chart, setChart] = useState<ChartLook>({
    scale: 'day',
    period: undefined,
    barColor: 'type',
  })
  function open(id: string) {
    // Opening the shown item again moves the focus back into the drawer.
    if (detail?.item.id === id) setFocusRequest({})
    source.onOpen(id)
  }
  const content = (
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
        />
      }
    >
      <PartLoader
        key={view}
        part={viewPart(view)}
        context={{
          ...source,
          saves,
          opened: detail?.item.id,
          onOpen: open,
          focusRef: focus.attach,
          chart,
          onChartChange: (change) => {
            setChart((current) => ({ ...current, ...change }))
          },
        }}
      />
    </ViewFrame>
  )
  return (
    <>
      <Tabs
        value={view}
        onValueChange={(next) => {
          if (next === 'table' || next === 'gantt' || next === 'board')
            source.onViewChange(next)
        }}
      >
        <PageHeader
          title={title}
          mark={<TypeIcon type={type} />}
          sidebarButton={sidebarButton}
          tabs={
            <TabList label={t('tabsViewList')}>
              <Tab value="table">{t('tabTable')}</Tab>
              {planned && <Tab value="gantt">{t('itemsGantt')}</Tab>}
              <Tab value="board">{t('tabBoard')}</Tab>
            </TabList>
          }
          actions={
            <Button
              size="sm"
              variant="primary"
              icon="Plus"
              onClick={() => {
                source.onCreate({})
              }}
            >
              {t('itemsNew')}
            </Button>
          }
        />
        <TabPanel value={view} focusable={false}>
          {content}
        </TabPanel>
      </Tabs>
      <WorkItemDrawer
        detail={detail}
        page={{ ...source, saves, title, space }}
        focusRequest={focusRequest}
        returnFocus={focus.ref}
        onClose={() => {
          source.onOpen(undefined)
        }}
      />
    </>
  )
}
