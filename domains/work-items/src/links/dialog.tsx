import { useMessages } from '@aster/i18n'
import { useOnScreen } from '@aster/platform'
import {
  FormDialog,
  SearchSelect,
  Select,
  type FormDialogProps,
} from '@aster/ui'
import { useState } from 'react'
import type { RecordPlace, RecordType } from '../record/api'
import type { FoundItem, LinkedItem, LinksApi } from './api'
import { linkTo, type End } from './ends'
import { linkRefusalText } from './texts'
import { useFoundItems } from './use-found-items'

type Chosen = {
  readonly kind: 'option'
  readonly id: string
  readonly label: string
}
const mostText = 200
function toChosen({ id, title }: FoundItem): Chosen {
  return { kind: 'option', id, label: title }
}

export function AddLinksDialog({
  api,
  place,
  ends,
  types,
  linked,
  open,
  onAdded,
  onClose,
  onClosed,
  returnFocus,
}: {
  readonly api: LinksApi
  readonly place: RecordPlace
  readonly ends: readonly [End, ...End[]]
  readonly types: readonly RecordType[]
  // Those that hang on the item already.
  readonly linked: readonly LinkedItem[]
  readonly onAdded: () => Promise<void>
  readonly onClose: () => void
} & Pick<FormDialogProps, 'open' | 'onClosed' | 'returnFocus'>) {
  const t = useMessages()
  const isOnScreen = useOnScreen()
  const [endKey, setEndKey] = useState(ends[0].key)
  const end = ends.find(({ key }) => key === endKey) ?? ends[0]
  const [query, setQuery] = useState('')
  const [chosen, setChosen] = useState<readonly Chosen[]>([])
  const [pending, setPending] = useState(false)
  // Why the form was not sent, or how far it came.
  const [problem, setProblem] = useState<{
    readonly field?: string
    readonly form?: string
    readonly focus?: object
  }>({})
  const text = query.trim().slice(0, mostText)
  const { found, phase } = useFoundItems(
    api,
    place.projectId,
    end.otherTypeId,
    text,
  )
  const taken = new Set([
    place.recordId,
    ...linked
      .filter(
        ({ relationId, direction }) =>
          relationId === end.relationId && direction === end.direction,
      )
      .map(({ record }) => record.id),
  ])
  const items = found.filter(({ id }) => !taken.has(id)).map(toChosen)
  const otherType =
    types.find(({ id }) => id === end.otherTypeId)?.name ?? end.name

  async function add() {
    setPending(true)
    // One after the other: those that are in stay in, also when the next one fails.
    for (const [index, { id, label }] of chosen.entries()) {
      const refusal = await api.add(
        place.projectId,
        linkTo(end, place.recordId, id),
      )
      if (refusal !== undefined) {
        setChosen(chosen.slice(index))
        setProblem({
          form: t('linksNotAddedWhy', {
            title: label,
            reason: linkRefusalText(t, refusal),
          }),
        })
        await onAdded()
        setPending(false)
        return
      }
    }
    await onAdded()
    if (isOnScreen()) onClose()
  }
  return (
    <FormDialog
      open={open}
      onOpenChange={onClose}
      onClosed={onClosed}
      returnFocus={returnFocus}
      title={t('linksAdd')}
      description={t('linksAddDetail')}
      submitLabel={t('membersAddSubmit')}
      cancelLabel={t('stepCancel')}
      pending={pending ? t('membersAddPending') : undefined}
      error={problem.form}
      onSubmit={() => {
        if (chosen.length > 0) {
          setProblem({})
          void add()
        } else setProblem({ field: t('linksNothing'), focus: {} })
      }}
    >
      {ends.length > 1 && (
        <Select
          label={t('linksRelation')}
          options={ends.map(({ key, name }) => ({ value: key, label: name }))}
          value={end.key}
          disabled={pending}
          onValueChange={(next) => {
            setEndKey(next)
            setProblem({})
            // Another relation leads to other items.
            setChosen([])
            setQuery('')
          }}
        />
      )}
      <SearchSelect
        multiple
        label={otherType}
        placeholder={t('linksChoose')}
        disabled={pending}
        items={items}
        search={{
          query,
          onQueryChange: setQuery,
          phase,
          note: text === '' ? t('linksSearchStart') : undefined,
        }}
        labels={{
          search: t('linksSearch'),
          empty: t('gridNoMatches'),
          searching: t('gridSearching'),
          failed: t('gridSearchFailed'),
          clear: t('gridClearSelection'),
          overflowText: (count) => t('gridMore', { count }),
          overflowLabel: (count) => t('avatarOverflow', { count }),
        }}
        value={chosen}
        onValueChange={(next) => {
          setProblem({})
          setChosen(next.map(({ id, label }) => toChosen({ id, title: label })))
        }}
        error={problem.field}
        focusRequest={problem.focus}
      />
    </FormDialog>
  )
}
