import { useMessages } from '@aster/i18n/work-items'
import { Block, Button, PlainTable, TrendChart } from '@aster/ui'
import { useState } from 'react'
import type { useDateTexts } from '../dates'
import type { SprintReport } from './api'
import { burndownTexts } from './burndown-texts'

// How many items were left on each day, as a chart or as a table.
export function Burndown({
  report,
  dates,
}: {
  report: SprintReport
  dates: ReturnType<typeof useDateTexts>
}) {
  const t = useMessages()
  const [asTable, setAsTable] = useState(false)
  const texts = burndownTexts(t, report, dates)
  if (!texts) return null
  const title = t('sprintBurndown')
  return (
    <Block
      title={title}
      description={
        report.historyComplete ? undefined : t('sprintHistoryPartial')
      }
      actions={
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            setAsTable(!asTable)
          }}
        >
          {t(asTable ? 'sprintAsChart' : 'sprintAsTable')}
        </Button>
      }
    >
      {asTable ? (
        <PlainTable label={title} columns={texts.columns} rows={texts.rows} />
      ) : (
        <TrendChart
          label={t('sprintBurndownText', {
            from: report.committed.itemCount,
            left: report.incomplete.itemCount,
          })}
          points={texts.points}
          lines={texts.lines}
          guide={texts.guide}
          format={texts.format}
        />
      )}
    </Block>
  )
}
