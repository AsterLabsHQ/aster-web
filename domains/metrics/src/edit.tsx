import { useMessages } from '@aster/i18n/metrics'
import { Button, ErrorMessage, Stack } from '@aster/ui'
import { useState } from 'react'
import type { ChartInput, MetricChart, MetricFailure } from './data/api'
import { useBoardWrites } from './data/writes'
import { ChartEditor } from './editor/dialog'
import { openChart } from './editor/draft'
import { ReadOnly } from './editor/read-only'
import { withLayout } from './layout'
import type { Opening } from './name-dialog'
import type { BoardContext } from './ports'
import { useReason } from './reasons'

export function EditChart({
  context,
  opening,
  position,
  chart,
}: {
  context: BoardContext
  opening: Opening
  position: number
  chart?: MetricChart | undefined
}) {
  const { names, api, board, withFilter } = context
  const t = useMessages()
  const reason = useReason()
  const { saveChart } = useBoardWrites(api, names.projectId, board.id)
  const [base, setBase] = useState(chart)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<MetricFailure>()
  const [latest, setLatest] = useState<MetricChart>()
  function submit(input: ChartInput) {
    if (busy || latest) return
    setBusy(true)
    setError(undefined)
    void saveChart(base, withLayout(input, base, position)).then((answer) => {
      setBusy(false)
      if (!answer) return
      if (answer.current) setLatest(answer.current)
      else if (typeof answer.saved === 'string') setError(answer.saved)
      else opening.onClose()
    })
  }
  return withFilter((filter) => (
    <ChartEditor
      chart={chart}
      names={names}
      busy={busy}
      onSave={submit}
      onClose={opening.onClose}
      onClosed={opening.onClosed}
      open={opening.open}
      returnFocus={opening.returnFocus}
      filter={filter}
      blocked={latest !== undefined}
      notice={
        latest ? (
          <Stack className="gap-2">
            <ErrorMessage>
              {t('mbSavedFirst', { name: latest.name })}
            </ErrorMessage>
            <ReadOnly chart={latest} names={names} labels={filter.labels} />
            <Button variant="secondary" onClick={opening.onClose}>
              {t('mbUseSaved')}
            </Button>
            {openChart(latest, names) && (
              <Button
                onClick={() => {
                  setBase(latest)
                  setLatest(undefined)
                }}
              >
                {t('mbKeep')}
              </Button>
            )}
          </Stack>
        ) : (
          error && <ErrorMessage>{reason(error)}</ErrorMessage>
        )
      }
    />
  ))
}
