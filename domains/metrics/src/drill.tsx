import { useMessages } from '@aster/i18n/metrics'
import {
  Button,
  Description,
  ErrorMessage,
  FormDialog,
  FormSkeleton,
  Inline,
  Stack,
} from '@aster/ui'
import { useEffect, useState } from 'react'
import type { MetricsApi } from './data/api'
import { useDrill } from './data/queries'
import { joinNames } from './name'
import type { Opening } from './name-dialog'
import type { BucketSelection } from './result'
import { useReason } from './reasons'

type Item = { projectId: string; recordId: string }

export function Drill({
  opening,
  api,
  boardId,
  chartId,
  refresh,
  refreshBoard,
  onItem,
}: {
  opening: Opening & { value: BucketSelection }
  api: MetricsApi
  boardId: string
  chartId: string
  refresh: () => void
  refreshBoard: () => void
  onItem: (item: Item) => void
}) {
  const t = useMessages()
  const reason = useReason()
  const { input, name } = opening.value
  const [pages, setPages] = useState([input])
  const [selected, select] = useState<Item>()
  const current = pages.at(-1) ?? input
  const [attempt, setAttempt] = useState(0)
  const answer = useDrill(api, boardId, chartId, current, attempt)
  const page = answer.state === 'ready' ? answer.value : undefined
  const stale = page === 'staleSource' || page === 'conflict'
  const [reload] = useState({ chart: refresh, board: refreshBoard })
  useEffect(() => {
    if (page === 'staleSource') reload.chart()
    if (page === 'conflict') reload.board()
  }, [page, reload])
  function retry() {
    setAttempt((value) => value + 1)
  }
  function content() {
    if (answer.state === 'loading')
      return <FormSkeleton label={t('placesLoading')} />
    if (page === undefined || typeof page === 'string')
      return (
        <>
          <ErrorMessage>{stale ? t('mbStale') : reason(page)}</ErrorMessage>
          {!stale && (
            <Button variant="secondary" onClick={retry}>
              {t('drawerRetry')}
            </Button>
          )}
        </>
      )
    const next = page.nextCursor
    return (
      <>
        {page.permissionFiltered === true && (
          <Description>{t('mbFiltered')}</Description>
        )}
        {!page.items.length && <Description>{t('mbNoData')}</Description>}
        {page.items.map(
          ({ projectId, record, typeName, statusName, object }, i) => (
            <Stack
              key={JSON.stringify([projectId, record.id, object?.id, i])}
              className="gap-1"
            >
              <Button
                variant="ghost"
                onClick={() => {
                  select({ projectId, recordId: record.id })
                  opening.onClose()
                }}
              >
                {record.title}
              </Button>
              <Description>
                {joinNames([typeName, statusName, object?.name])}
              </Description>
            </Stack>
          ),
        )}
        <Inline className="gap-2">
          {pages.length > 1 && (
            <Button
              variant="secondary"
              onClick={() => {
                setPages(pages.slice(0, -1))
              }}
            >
              {t('mbPrevious')}
            </Button>
          )}
          {next !== undefined && next !== '' && (
            <Button
              variant="secondary"
              onClick={() => {
                setPages([...pages, { ...input, cursor: next }])
              }}
            >
              {t('mbNext')}
            </Button>
          )}
        </Inline>
      </>
    )
  }
  return (
    <FormDialog
      open={opening.open}
      onOpenChange={opening.onClose}
      returnFocus={opening.returnFocus}
      title={t('mbItems')}
      description={name}
      submitLabel={t('close')}
      onSubmit={opening.onClose}
      onClosed={() => {
        opening.onClosed()
        if (selected) onItem(selected)
      }}
    >
      {content()}
    </FormDialog>
  )
}
