import { useLocale } from '@aster/i18n'
import { useMessages } from '@aster/i18n/metrics'
import {
  Button,
  Description,
  ErrorMessage,
  FormSkeleton,
  MetricChart,
  useOpening,
  type DetailDrawerProps,
  type ReturnFocus,
} from '@aster/ui'
import { useState } from 'react'
import type { MetricChart as Chart } from './data/api'
import { useReport } from './data/queries'
import { metricFormat } from './decimals'
import { Drill } from './drill'
import { useMetricLabels } from './editor/labels'
import { joinNames } from './name'
import type { BoardContext } from './ports'
import { projectResult, type BucketSelection } from './result'
import { useReason } from './reasons'

type Opened = Parameters<BoardContext['renderItem']>[0]

export function Report({
  context,
  chart,
}: {
  context: BoardContext
  chart: Chart
}) {
  const { api, board, names, renderItem } = context
  const t = useMessages()
  const labels = useMetricLabels()
  const reason = useReason()
  const locale = useLocale()
  const { now, start } = useOpening<BucketSelection>()
  const [opened, setOpened] = useState<
    Pick<Opened, 'place' | 'open' | 'focusRequest'> &
      Pick<DetailDrawerProps, 'returnFocus'>
  >()
  const { answer, refresh, refreshBoard } = useReport(api, board, chart)
  const result = answer.state === 'ready' ? answer.value : undefined
  const { display } = chart
  const current =
    result !== undefined &&
    typeof result !== 'string' &&
    result.boardRevision === board.revision &&
    result.chartRevision === chart.revision
      ? result
      : undefined
  function content() {
    if (answer.state === 'loading')
      return (
        <MetricChart
          placeholder={<FormSkeleton label={t('placesLoading')} />}
        />
      )
    if (!current || !display) {
      const changed = typeof result === 'object'
      return (
        <MetricChart
          placeholder={
            <>
              <ErrorMessage>
                {changed ? t('mbChanged') : reason(result)}
              </ErrorMessage>
              <Button
                variant="secondary"
                onClick={changed ? refreshBoard : refresh}
              >
                {changed ? t('mbRefresh') : t('drawerRetry')}
              </Button>
            </>
          }
        />
      )
    }
    const { categories, series, selection } = projectResult(
      chart,
      display,
      current,
      names,
      labels,
      {
        locale,
        measure: (position) => t('mbMeasure', { position }),
        join: joinNames,
      },
    )
    function select(category: number, column: number, focus: ReturnFocus) {
      const bucket = selection(category, column)
      if (bucket) start(bucket, focus)
    }
    const onSelect = chart.updateMode === 'snapshot' ? undefined : select
    return (
      <MetricChart
        label={chart.name}
        kind={display.type}
        showValues={display.showValues}
        categories={categories}
        series={series}
        format={metricFormat(locale)}
        labels={{
          category: t('mbCategory'),
          other: t('mbOther'),
          missing: t('mbGap'),
          empty: t('mbNoData'),
          table: t('mbToTable'),
          chart: t('mbToChart'),
        }}
        onSelect={onSelect}
      />
    )
  }
  return (
    <>
      {current?.permissionFiltered === true && (
        <Description>{t('mbFiltered')}</Description>
      )}
      {content()}
      {now && (
        <Drill
          key={now.number}
          opening={now}
          api={api}
          boardId={board.id}
          chartId={chart.id}
          refresh={refresh}
          refreshBoard={refreshBoard}
          onItem={(place) => {
            setOpened({
              open: true,
              place,
              focusRequest: {},
              returnFocus: now.returnFocus ?? { current: null },
            })
          }}
        />
      )}
      {opened &&
        renderItem({
          ...opened,
          onClose: () => {
            setOpened({ ...opened, open: false })
          },
          onChanged: refreshBoard,
        })}
    </>
  )
}
