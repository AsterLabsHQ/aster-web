import { useMessages } from '@aster/i18n/panoramas'
import {
  Button,
  EmptyState,
  NoticeBar,
  PlaceSkeleton,
  SearchField,
  Spinner,
  ViewFrame,
  type useListFocus,
} from '@aster/ui'
import { useEffect, useEffectEvent, useState } from 'react'
import type {
  PanoramaApi,
  PanoramaItem,
  PanoramaQuery,
  PanoramaView,
  Place,
} from '../data/api'
import { commands } from '../context'
import { useRefusal } from '../texts'
import { ResultsGrid } from './results'
import {
  arranged,
  available,
  initial,
  requestFor,
  usesDefaults,
  type Query,
} from './query'
import { Toolbar } from './toolbar'
import { useRows } from './use-rows'
import { useTypes } from './use-types'

export type TableProps = {
  readonly api: PanoramaApi
  readonly view: PanoramaView
  readonly opened: Place | undefined
  readonly onOpen: (place: Place) => void
  readonly onRemove: (item: PanoramaItem) => void
  readonly focusRef: ReturnType<typeof useListFocus>['attach']
  readonly onRefresh: () => void
}

function Results({
  props,
  query,
  input,
  onChange,
}: {
  props: TableProps
  query: Query
  input: PanoramaQuery
  onChange: (next: Query) => void
}) {
  const { api, view, opened, focusRef, onOpen, onRemove, onRefresh } = props
  const t = useMessages()
  const explain = useRefusal()
  const rows = useRows(api, view.id, view.revision, input)
  const { result, refusal, generation } = rows
  const types = useTypes(api, result.rows)
  const refresh = useEffectEvent(onRefresh)
  useEffect(() => {
    if (refusal === 'gone' || refusal === 'forbidden' || generation > 0)
      refresh()
  }, [refusal, generation])
  function retry() {
    onRefresh()
    rows.retry()
  }
  if (refusal || rows.failed) {
    const skip = refusal === 'defaults'
    return (
      <EmptyState
        level={2}
        alert
        icon={commands.alert}
        title={refusal ? explain(refusal) : t('recordFailed')}
        action={
          skip
            ? {
                label: t('panoGridSkip'),
                onClick: () => {
                  onChange({ ...query, skip: true })
                },
              }
            : { label: t('drawerRetry'), onClick: retry }
        }
      />
    )
  }
  if (rows.pending) return <PlaceSkeleton label={t('placesLoading')} />
  if (result.ids.length === 0)
    return (
      <EmptyState level={2} icon={commands.mark} title={t('panoGridNone')} />
    )
  const saved = usesDefaults(query) ? view.defaultOperations : undefined
  const sort = query.sort ?? arranged(saved?.sortColumnId, saved?.sortDirection)
  const again = rows.retryPage ?? types.retry
  return (
    <ViewFrame
      fill
      footer={
        again ? (
          <NoticeBar
            label={view.name}
            icon={commands.alert}
            text={t(
              rows.retryPage ? 'inboxMoreFailed' : 'panoGridDetailsFailed',
            )}
          >
            <Button onClick={again}>{t('drawerRetry')}</Button>
          </NoticeBar>
        ) : rows.more ? (
          <Spinner label={t('placesLoading')} />
        ) : undefined
      }
    >
      <ResultsGrid
        key={result.revision}
        view={view}
        result={result}
        sort={sort}
        group={query.group ?? saved?.groupColumnId}
        onSort={(next) => {
          onChange({ ...query, sort: next })
        }}
        opened={opened}
        onOpen={onOpen}
        onRemove={onRemove}
        focusRef={focusRef}
        report={rows.report}
        find={types.find}
      />
    </ViewFrame>
  )
}

export function PanoramaTable(props: TableProps) {
  const t = useMessages()
  const { view } = props
  const fields = available(view.columns ?? [])
  const [query, change] = useState(initial)
  const input = requestFor(query, fields)
  const saved = usesDefaults(query)
  function reset() {
    change({ ...initial, text: query.text, skip: saved })
  }
  return (
    <ViewFrame
      fill
      toolbar={
        <>
          {fields.length === 0 &&
          !query.sort &&
          query.group === undefined &&
          query.rules.length === 0 ? (
            <SearchField
              label={t('panoGridSearch')}
              placeholder={t('panoGridSearch')}
              clearLabel={t('viewClearSearch')}
              value={query.text}
              onValueChange={(text) => {
                change({ ...query, text })
              }}
            />
          ) : (
            <Toolbar query={query} fields={fields} onChange={change} />
          )}
          {(view.defaultOperations !== undefined || query.skip) && (
            <NoticeBar
              icon={commands.mark}
              label={t('panoGridToolbar')}
              text={t(saved ? 'panoGridDefaults' : 'panoGridPersonal')}
            >
              <Button onClick={reset}>
                {t(saved ? 'panoGridSkip' : 'panoGridReset')}
              </Button>
            </NoticeBar>
          )}
        </>
      }
    >
      {typeof input === 'string' ? (
        <EmptyState level={2} icon={commands.alert} alert title={t(input)} />
      ) : (
        <Results
          key={JSON.stringify([view.id, view.revision, input])}
          props={props}
          query={query}
          input={input}
          onChange={change}
        />
      )}
    </ViewFrame>
  )
}
