import { useMessages } from '@aster/i18n/work-items'
import { useOnScreen } from '@aster/platform'
import {
  FormDialog,
  SearchSelect,
  Select,
  type FormDialogProps,
} from '@aster/ui'
import { useState } from 'react'
import type { RecordPlace, RecordType } from '../record/api'
import type { FoundItem, Link, LinkedItem, LinksApi } from './api'
import { isAt, linkTo, type End } from './ends'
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
  onAdd,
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
  // Resolves to the reason when the server refuses.
  readonly onAdd: (link: Link, title: string) => Promise<string | undefined>
  readonly onAdded: () => Promise<void>
  readonly onClose: () => void
} & Pick<FormDialogProps, 'open' | 'onClosed' | 'returnFocus'>) {
  const t = useMessages()
  const isOnScreen = useOnScreen()
  const [endKey, setEndKey] = useState(ends[0].key)
  const end = ends.find(({ key }) => key === endKey) ?? ends[0]
  const [query, setQuery] = useState('')
  const [chosen, setChosen] = useState<readonly Chosen[]>([])
  // Everything that was chosen in this form, also what was taken out again.
  const [picked, setPicked] = useState<readonly Chosen[]>([])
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
    ...linked.filter((item) => isAt(end, item)).map(({ record }) => record.id),
  ])
  // Before a search, the list shows what was chosen, so somebody can take it out again.
  const items = (text === '' ? picked : found.items.map(toChosen)).filter(
    ({ id }) => !taken.has(id),
  )
  const otherType =
    types.find(({ id }) => id === end.otherTypeId)?.name ?? end.name

  async function add() {
    setPending(true)
    // One after the other: those that are in stay in, also when the next one fails.
    for (const entry of chosen.entries()) {
      const [index, { id, label }] = entry
      const reason = await onAdd(linkTo(end, place.recordId, id), label)
      if (reason !== undefined) {
        setChosen(chosen.slice(index))
        setProblem({
          form: t('linksNotAddedWhy', {
            title: label,
            reason,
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
            setPicked([])
            setQuery('')
          }}
        />
      )}
      <SearchSelect
        multiple
        allowClear
        label={otherType}
        placeholder={t('linksChoose')}
        disabled={pending}
        items={items}
        search={{
          query,
          onQueryChange: setQuery,
          phase,
          note:
            text === ''
              ? t('linksSearchStart')
              : found.partial
                ? t('linksSearchMore')
                : undefined,
        }}
        labels={{
          search: t('linksSearch'),
          empty: t('gridNoMatches'),
          searching: t('gridSearching'),
          failed: t('searchFailed'),
          clear: t('gridClearSelection'),
          overflowText: (count) => t('gridMore', { count }),
          overflowLabel: (count) => t('gridMoreLabel', { count }),
        }}
        value={chosen}
        onValueChange={(next) => {
          setProblem({})
          const now = next.map(({ id, label }) =>
            toChosen({ id, title: label }),
          )
          setChosen(now)
          setPicked([
            ...picked,
            ...now.filter(({ id }) => !picked.some((one) => one.id === id)),
          ])
        }}
        error={problem.field}
        focusRequest={problem.focus}
      />
    </FormDialog>
  )
}
