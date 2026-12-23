import type { GridOptionChoice } from '@aster/grid'
import { useMessages } from '@aster/i18n'
import {
  DateAnchor,
  DateRangePicker,
  Field,
  FieldList,
  GridValue,
  Inline,
  ItemSection,
  SearchSelect,
  Tag,
  TextEdit,
  formatCalendarDate,
  parseDateRange,
  useChoiceSearch,
  type Choice,
  type DateRangePickerProps,
  type FieldProps,
} from '@aster/ui'
import type { PersonChoice } from '@aster/view-query'
import { useState, type ReactNode } from 'react'
import { PersonAvatar } from './comments'
import { useDateLabels, useDateTexts } from './dates'
import { isEstimate } from './estimate'
import { usePersonOf } from './people'
import { usePickerLabels } from './picker-labels'
import type {
  WorkItem,
  WorkItemChange,
  WorkItemPeople,
  WorkItemsSource,
} from './types'
import type { Saves } from './use-saves'

type Page = Pick<
  WorkItemsSource,
  'schema' | 'today' | 'calendar' | 'locale'
> & { readonly saves: Saves }

function toChoice(choice: GridOptionChoice): Choice {
  return { kind: 'option', ...choice }
}

function matches(people: readonly PersonChoice[]): readonly Choice[] {
  return people
}

// Closing saves the choices, as in a table cell.
function LabelsEditor({
  choices,
  value,
  onChange,
  onOpenChange,
}: {
  choices: readonly GridOptionChoice[]
  value: readonly GridOptionChoice[]
  onChange: (ids: readonly string[]) => void
  onOpenChange: (open: boolean) => void
}) {
  const t = useMessages()
  const { labels } = usePickerLabels()
  // A change by somebody else is no edit of this person.
  const [start] = useState(value)
  const [draft, setDraft] = useState(() => value.map(toChoice))
  function changeOpen(open: boolean) {
    const ids = draft.map(({ id }) => id)
    if (
      !open &&
      (ids.length !== start.length || start.some(({ id }) => !ids.includes(id)))
    )
      onChange(ids)
    onOpenChange(open)
  }
  return (
    <SearchSelect
      defaultOpen
      onOpenChange={changeOpen}
      multiple
      label={t('gridTags')}
      labelHidden
      placeholder={t('formEmpty')}
      items={choices.map(toChoice)}
      labels={labels}
      value={draft}
      onValueChange={(next) => {
        setDraft([...next])
      }}
      allowClear
    />
  )
}

function OwnerEditor({
  people,
  value,
  onChange,
  onOpenChange,
}: {
  people: WorkItemPeople
  value: PersonChoice | undefined
  onChange: (id: string | undefined) => void
  onOpenChange: (open: boolean) => void
}) {
  const t = useMessages()
  const { directory } = usePickerLabels()
  const [query, setQuery] = useState('')
  const { items, phase } = useChoiceSearch(query, people.search, matches)
  return (
    <SearchSelect
      defaultOpen
      onOpenChange={onOpenChange}
      label={t('gridOwner')}
      labelHidden
      placeholder={t('formEmpty')}
      items={items}
      labels={directory}
      search={{ query, onQueryChange: setQuery, phase }}
      value={value ?? null}
      onValueChange={(choice) => {
        onChange(choice?.id)
      }}
      allowClear
    />
  )
}

function ScheduleEditor({
  page,
  item: { start, due },
  onChange,
  onClose,
}: {
  page: Page
  item: WorkItem
  onChange: (patch: WorkItemChange['patch']) => void
  onClose: () => void
}) {
  const t = useMessages()
  const dates = useDateLabels(page.locale)
  const texts = useDateTexts(page.today)
  const [anchor, setAnchor] = useState<DateRangePickerProps['anchor']>(null)
  const [draft, setDraft] = useState({
    start: start ? formatCalendarDate(start) : '',
    end: due ? formatCalendarDate(due) : '',
  })
  function finish(from: string, to: string) {
    const range = parseDateRange(from, to, dates.labels)
    const changed =
      from !== (start ? formatCalendarDate(start) : '') ||
      to !== (due ? formatCalendarDate(due) : '')
    if (changed && range.error === undefined)
      onChange({ start: range.start, due: range.end })
    onClose()
  }
  return (
    <>
      <DateAnchor attach={setAnchor}>
        <GridValue tone="date">{texts.range(start, due)}</GridValue>
      </DateAnchor>
      {anchor && (
        <DateRangePicker
          anchor={anchor}
          label={t('gridSchedule')}
          locale={dates.locale}
          weekStartsOn={dates.weekStartsOn}
          today={page.today}
          calendar={page.calendar}
          labels={dates.labels}
          startText={draft.start}
          endText={draft.end}
          returnFocus
          commitOnPick
          onChange={(from, to, commit) => {
            setDraft({ start: from, end: to })
            if (commit) finish(from, to)
          }}
          onExit={(reason) => {
            if (reason === 'escape') onClose()
            else finish(draft.start, draft.end)
          }}
        />
      )}
    </>
  )
}

type FieldId =
  | 'status'
  | 'priority'
  | 'owner'
  | 'schedule'
  | 'estimate'
  | 'labels'
  | 'description'

export function WorkItemFields({ item, page }: { item: WorkItem; page: Page }) {
  const t = useMessages()
  const texts = useDateTexts(page.today)
  const { labels: picker } = usePickerLabels()
  const { statuses, priorities, labels, people } = page.schema
  const [active, setActive] = useState<FieldId>()
  const { save, state } = page.saves
  const empty = t('formEmpty')
  const status = statuses.find(({ id }) => id === item.status)
  const priority = priorities.find(({ id }) => id === item.priority)
  const owner = usePersonOf(people)(item.owner)
  const tags = labels.filter(({ id }) => item.labels.includes(id))
  function send(field: FieldId, patch: WorkItemChange['patch']) {
    void save([{ id: item.id, field }], [{ id: item.id, patch }])
  }
  function close(open: boolean) {
    if (!open) setActive(undefined)
  }
  function progress(field: FieldId): FieldProps['status'] {
    const saved = state(item.id, field)
    if (saved === undefined) return undefined
    return saved === 'pending'
      ? { kind: 'saving', label: t('gridSaving') }
      : { kind: 'error', text: saved.error }
  }
  function edit(
    field: FieldId,
    label: string,
    editor: ReactNode,
  ): NonNullable<FieldProps['edit']> {
    return {
      label: t('formEdit', { field: label.toLowerCase() }),
      editing: active === field,
      onEditingChange: (editing) => {
        setActive(editing ? field : undefined)
      },
      editor,
    }
  }
  function text(
    field: FieldId,
    label: string,
    value: string,
    patchOf: (value: string) => WorkItemChange['patch'],
    validate?: (value: string) => string | undefined,
  ) {
    return edit(
      field,
      label,
      <TextEdit
        multiline={field === 'description'}
        label={label}
        value={value}
        validate={validate}
        onCommit={(next) => {
          send(field, patchOf(next))
        }}
        onClose={() => {
          setActive(undefined)
        }}
      />,
    )
  }
  function single(
    field: 'status' | 'priority',
    label: string,
    choices: readonly GridOptionChoice[],
    value: GridOptionChoice | undefined,
    allowClear: boolean,
  ) {
    return edit(
      field,
      label,
      <SearchSelect
        defaultOpen
        onOpenChange={close}
        label={label}
        labelHidden
        placeholder={empty}
        items={choices.map(toChoice)}
        labels={picker}
        value={value ? toChoice(value) : null}
        onValueChange={(choice) => {
          if (choice || field === 'priority')
            send(
              field,
              choice && field === 'status'
                ? { status: choice.id }
                : { priority: choice?.id },
            )
        }}
        allowClear={allowClear}
      />,
    )
  }
  return (
    <ItemSection title={t('drawerSummary')}>
      <FieldList columns={2}>
        <Field
          label={t('gridStatus')}
          emptyText={empty}
          status={progress('status')}
          edit={single('status', t('gridStatus'), statuses, status, false)}
        >
          {status && (
            <Tag hue={status.hue} variant={status.variant}>
              {status.label}
            </Tag>
          )}
        </Field>
        <Field
          label={t('gridPriority')}
          emptyText={empty}
          status={progress('priority')}
          edit={single(
            'priority',
            t('gridPriority'),
            priorities,
            priority,
            true,
          )}
        >
          {priority && <Tag hue={priority.hue}>{priority.label}</Tag>}
        </Field>
        <Field
          label={t('gridOwner')}
          emptyText={empty}
          status={progress('owner')}
          edit={edit(
            'owner',
            t('gridOwner'),
            <OwnerEditor
              people={people}
              value={owner}
              onOpenChange={close}
              onChange={(id) => {
                send('owner', { owner: id })
              }}
            />,
          )}
        >
          {owner && (
            <Inline className="items-center gap-1">
              <PersonAvatar person={owner} />
              {owner.label}
            </Inline>
          )}
        </Field>
        <Field
          label={t('gridEstimate')}
          emptyText={empty}
          status={progress('estimate')}
          edit={text(
            'estimate',
            t('gridEstimate'),
            item.estimate ?? '',
            (estimate) => ({
              estimate: estimate === '' ? undefined : estimate,
            }),
            (value) =>
              isEstimate(value) ? undefined : t('itemsEstimateInvalid'),
          )}
        >
          {item.estimate !== undefined &&
            t('itemsHours', { hours: item.estimate })}
        </Field>
      </FieldList>
      <FieldList>
        <Field
          label={t('gridSchedule')}
          emptyText={empty}
          status={progress('schedule')}
          edit={edit(
            'schedule',
            t('gridSchedule'),
            <ScheduleEditor
              page={page}
              item={item}
              onChange={(patch) => {
                send('schedule', patch)
              }}
              onClose={() => {
                setActive(undefined)
              }}
            />,
          )}
        >
          {(item.start ?? item.due) && texts.range(item.start, item.due)}
        </Field>
        <Field
          label={t('gridTags')}
          emptyText={empty}
          status={progress('labels')}
          edit={edit(
            'labels',
            t('gridTags'),
            <LabelsEditor
              choices={labels}
              value={tags}
              onOpenChange={close}
              onChange={(ids) => {
                send('labels', { labels: ids })
              }}
            />,
          )}
        >
          {tags.length > 0 && (
            <Inline className="items-center gap-1">
              {tags.map(({ id, hue, label }) => (
                <Tag key={id} hue={hue}>
                  {label}
                </Tag>
              ))}
            </Inline>
          )}
        </Field>
        <Field
          multiline
          label={t('formDescription')}
          emptyText={empty}
          status={progress('description')}
          edit={text(
            'description',
            t('formDescription'),
            item.description,
            (description) => ({ description }),
          )}
        >
          {item.description}
        </Field>
      </FieldList>
    </ItemSection>
  )
}
