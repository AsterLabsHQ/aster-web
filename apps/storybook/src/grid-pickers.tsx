import type {
  CellContent,
  GridCellCommit,
  GridColumnWithoutDateRange,
  GridOptionChoice,
  GridPerson,
  GridSearchSignal,
} from '@aster/grid'
import { useMessages } from '@aster/i18n'
import { Button, Inline } from '@aster/ui'
import { useCallback, useState } from 'react'

function useDirectory() {
  const t = useMessages()
  const [directory] = useState(() =>
    (
      [
        'gridPersonA',
        'gridPersonB',
        'gridAgent',
        'gridPersonC',
        'gridPersonD',
      ] as const
    ).map((memberId) => ({
      memberId,
      name: t(memberId),
      agent: memberId === 'gridAgent',
    })),
  )
  const [hold, setHold] = useState(false)
  const [fail, setFail] = useState(false)
  const [canceled, setCanceled] = useState(false)
  const [waiting, setWaiting] = useState<(() => void)[]>([])
  const search = useCallback(
    async (query: string, signal: GridSearchSignal) => {
      if (fail) throw new Error('GRID_DIRECTORY_UNAVAILABLE')
      if (hold && query !== '') {
        const cancel = () => {
          setCanceled(true)
        }
        signal.addEventListener('abort', cancel, { once: true })
        // Let canceled requests finish too, so a newer result can arrive first.
        await new Promise<void>((resolve) => {
          setWaiting((current) => [...current, resolve])
        })
        signal.removeEventListener('abort', cancel)
      }
      return directory.filter((person) =>
        person.name.toLowerCase().includes(query.toLowerCase()),
      )
    },
    [directory, hold, fail],
  )
  function toggleHold() {
    for (const release of waiting) release()
    setWaiting([])
    setCanceled(false)
    setHold(!hold)
  }
  return {
    directory,
    search,
    controls: (
      <Inline className="gap-2">
        <Button onClick={toggleHold}>
          {t(hold ? 'gridReleaseSearches' : 'gridHoldSearches')}
        </Button>
        <Button
          disabled={waiting.length === 0}
          onClick={() => {
            waiting.at(-1)?.()
            setWaiting(waiting.slice(0, -1))
          }}
        >
          {t('gridReleaseLatest')}
        </Button>
        <Button
          onClick={() => {
            setFail(!fail)
          }}
        >
          {t(fail ? 'gridRetrySearches' : 'gridFailSearches')}
        </Button>
        {canceled && <output>{t('gridSearchCanceled')}</output>}
      </Inline>
    ),
  }
}

export function usePickers(locale: 'en' | 'zh-CN') {
  const names = new Intl.ListFormat(locale)
  const t = useMessages()
  const { search, directory, controls } = useDirectory()
  const [cells, setCells] = useState(new Map<string, GridCellCommit>())
  function onCellCommit(commit: GridCellCommit) {
    setCells((current) =>
      new Map(current).set(commit.rowId + ':' + commit.columnId, commit),
    )
  }
  const statuses: GridOptionChoice[] = [
    { id: 'active', label: t('gridInProgress'), hue: 'blue' },
    { id: 'review', label: t('gridReview'), hue: 'purple' },
    { id: 'done', label: t('gridDone'), hue: 'green' },
    { id: 'blocked', label: t('gridBlocked'), hue: 'orange', disabled: true },
  ]
  const labels: GridOptionChoice[] = [
    { id: 'web', label: t('gridWeb'), hue: 'blue' },
    { id: 'platform', label: t('gridPlatform'), hue: 'teal' },
    { id: 'mobile', label: t('gridMobile'), hue: 'orange' },
  ]
  function options(
    choices: readonly GridOptionChoice[],
    ids: readonly string[],
  ): CellContent {
    if (!ids.length) return { kind: 'empty' }
    return {
      kind: 'options',
      options: ids.flatMap((id) =>
        choices.filter((choice) => choice.id === id),
      ),
      overflowText: (count) => t('gridMore', { count }),
      overflowLabel: (count) => t('gridMoreLabel', { count }),
    }
  }
  function status(row: number) {
    const cell = cells.get(String(row) + ':status')
    return cell?.kind === 'options-single'
      ? cell.value
      : (statuses.at(row % 3)?.id ?? null)
  }
  function tags(row: number) {
    const cell = cells.get(String(row) + ':tags')
    return cell?.kind === 'options-multiple'
      ? cell.value
      : row % 2 === 0
        ? ['web', 'platform']
        : ['mobile']
  }
  function owner(row: number): GridPerson | null {
    const cell = cells.get(String(row) + ':owner')
    return cell?.kind === 'person-single'
      ? cell.value
      : (directory.at(row % directory.length) ?? null)
  }
  function reviewers(row: number) {
    const cell = cells.get(String(row) + ':reviewers')
    return cell?.kind === 'person-multiple'
      ? cell.value
      : directory.slice(0, 4 - (row % 3))
  }
  const columns: GridColumnWithoutDateRange<number>[] = [
    {
      id: 'status',
      header: t('gridStatus'),
      width: 164,
      minWidth: 140,
      maxWidth: 320,
      cell: (row) => {
        const value = status(row)
        return options(statuses, value === null ? [] : [value])
      },
      edit: {
        kind: 'options',
        choices: statuses,
        allowClear: true,
        value: status,
      },
    },
    {
      id: 'tags',
      header: t('gridTags'),
      width: 220,
      minWidth: 140,
      maxWidth: 400,
      cell: (row) => options(labels, tags(row)),
      edit: {
        kind: 'options',
        choices: labels,
        multiple: true,
        allowClear: true,
        value: tags,
        validate: (ids) =>
          ids.length === 0 ? t('gridLabelsRequired') : undefined,
      },
    },
    {
      id: 'owner',
      header: t('gridOwner'),
      width: 180,
      minWidth: 140,
      maxWidth: 320,
      cell: (row) => {
        const value = owner(row)
        return value === null ? { kind: 'empty' } : { kind: 'person', ...value }
      },
      edit: { kind: 'person', search, allowClear: true, value: owner },
    },
    {
      id: 'reviewers',
      header: t('gridReviewers'),
      width: 188,
      minWidth: 140,
      maxWidth: 360,
      cell: (row) => {
        const people = reviewers(row)
        return people.length === 0
          ? { kind: 'empty' }
          : {
              kind: 'people',
              people,
              label: t('avatarParticipants', {
                names: names.format(people.map((person) => person.name)),
              }),
              overflowText: (count) => t('avatarOverflowText', { count }),
              overflowLabel: (count) => t('avatarOverflow', { count }),
            }
      },
      edit: {
        kind: 'person',
        search,
        multiple: true,
        allowClear: true,
        value: reviewers,
      },
    },
  ]
  const common = {
    clearLabel: t('gridClearSelection'),
    removeLabel: (label: string) => t('tagRemove', { label }),
    emptyResultsText: t('gridNoMatches'),
  }
  const editLabels = {
    options: { ...common, filterPlaceholder: t('gridFilterOptions') },
    person: {
      ...common,
      filterPlaceholder: t('gridFilterPeople'),
      searchingText: t('gridSearching'),
      searchErrorText: t('gridSearchFailed'),
    },
  }
  return { columns, editLabels, onCellCommit, controls }
}
