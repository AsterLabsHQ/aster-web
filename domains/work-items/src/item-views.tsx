import { useMessages } from '@aster/i18n/work-items'
import {
  Button,
  PageHeader,
  Tab,
  TabList,
  TabPanel,
  Tabs,
  ViewFrame,
  ViewBar,
  type ViewBarProps,
  type useListFocus,
} from '@aster/ui'
import { ViewToolbar } from '@aster/view-query'
import type { ReactNode } from 'react'
import { useDateLabels } from './dates'
import { useViewFields } from './fields/query'
import type { WorkItemsSource } from './types'
import type { Saves } from './use-saves'
import { useViewLabels } from './view-labels'
import { views } from './view-looks'
import { useLooks } from './view-preferences'
import type { ListRules } from './view-props'

export type ItemViewsProps = {
  readonly title: string
  readonly mark: ReactNode
  readonly sidebarButton?: ReactNode
  readonly source: Omit<WorkItemsSource, 'detail' | 'onOpen' | 'onChange'> & {
    // What the person should know about the present grouping.
    readonly groupHint?: string | undefined
    readonly rules?: ListRules
  }
  readonly saves: Saves
  readonly opened: string | undefined
  readonly onOpen: (id: string) => void
  readonly focusRef: ReturnType<typeof useListFocus>['attach']
  // Stands in for the items while there are none to show.
  readonly notice?: ReactNode
  readonly bar?: Omit<ViewBarProps, 'children'>
  readonly trailing?: ReactNode
  readonly viewNotice?: ReactNode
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
  bar,
  trailing,
  viewNotice,
}: ItemViewsProps) {
  const { query, schema, today, calendar, onCreate } = source
  const t = useMessages()
  const fields = useViewFields(schema)
  const dates = useDateLabels(source.locale)
  const looks = useLooks(today)
  const context = {
    ...source,
    saves,
    opened,
    onOpen,
    focusRef,
    looks,
  }
  const offered = views.filter(({ fits }) => fits(context))
  const shown = offered.find(({ id }) => id === source.view) ?? offered[0]
  const current = shown?.id ?? source.view
  const labels = useViewLabels()
  const content = (
    <ViewFrame
      fill
      toolbar={
        <>
          <ViewToolbar
            label={t('viewToolbar')}
            fields={fields}
            query={query}
            onQueryChange={source.onQueryChange}
            labels={labels}
            dates={{ ...dates, today, calendar }}
            maxConditions={20}
            singleGroup={source.rules !== undefined}
            groupHint={source.groupHint}
            busy={source.busy}
            trailing={
              <>
                {trailing}
                {source.onRetry && (
                  <Button
                    size="sm"
                    variant="ghost"
                    icon="RefreshCw"
                    onClick={source.onRetry}
                  >
                    {t('recordEarlierFailed')}
                  </Button>
                )}
              </>
            }
          />
          {viewNotice}
        </>
      }
    >
      {notice ?? shown?.render(context)}
    </ViewFrame>
  )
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
        {bar ? (
          <ViewBar
            items={bar.items}
            value={bar.value}
            onValueChange={bar.onValueChange}
            onCreate={bar.onCreate}
            actions={bar.actions}
            focusRequest={bar.focusRequest}
            labels={bar.labels}
          >
            {content}
          </ViewBar>
        ) : (
          content
        )}
      </TabPanel>
    </Tabs>
  )
}
