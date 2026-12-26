import type { GridOptionChoice } from '@aster/grid'
import { useMessages } from '@aster/i18n/work-items'
import {
  Field,
  FieldList,
  Inline,
  ItemSection,
  Tag,
  TextLink,
  type FieldProps,
} from '@aster/ui'
import { useRef, useState, type ReactNode } from 'react'
import { PersonAvatar } from './comments'
import {
  ChoiceEditor,
  kindOf,
  toTag,
  useFieldReading,
  type EditorPage,
  type FieldDisplay,
} from './fields'
import type {
  WorkItem,
  WorkItemDetail,
  WorkItemField,
  WorkItemsSource,
  WorkItemStatus,
  WorkItemStepForm,
} from './types'
import { StepDialog } from './step-form'
import type { Saves } from './use-saves'

export type FieldsPage = EditorPage &
  Pick<WorkItemsSource, 'schema'> & {
    readonly saves: Saves
    // What this person may only read, besides the read-only fields.
    readonly locked?: {
      readonly title: boolean
      readonly status: boolean
    }
  }

// Short values stand in two columns.
function isShort({ type }: WorkItemField) {
  return kindOf(type).place === 'short'
}

// A section of its own shows the others.
function isWide({ type }: WorkItemField) {
  const { place } = kindOf(type)
  return place === 'row' || place === 'lines'
}

function Tags({ options }: { options: readonly GridOptionChoice[] }) {
  return (
    <Inline className="items-center gap-1">
      {options.map(({ id, hue, label, variant }) => (
        <Tag key={id} hue={hue} variant={variant}>
          {label}
        </Tag>
      ))}
    </Inline>
  )
}

// No component: `Field` shows a cut text in full when it gets the plain text.
function drawn(display: FieldDisplay): ReactNode {
  switch (display.kind) {
    case 'text':
    case 'number':
    case 'date':
      return display.text
    case 'link':
      return <TextLink href={display.href}>{display.href}</TextLink>
    case 'options':
      return <Tags options={display.options} />
    case 'words':
      return <Tags options={display.words.map(toTag)} />
    case 'flag':
      return display.choice.label
    case 'people':
      return (
        <Inline className="items-center gap-2">
          {display.people.map((person) => (
            <Inline key={person.id} className="items-center gap-1">
              <PersonAvatar person={person} />
              {person.label}
            </Inline>
          ))}
        </Inline>
      )
  }
}

type Item = Pick<WorkItem, 'id' | 'status' | 'values'>

// One editor is open at a time, wherever its field stands.
type Editing = {
  readonly field: string | undefined
  readonly onChange: (field: string | undefined) => void
}

type Place = {
  readonly item: Item
  readonly page: FieldsPage
  readonly editing: Editing
}

function useFieldState({ item, page, editing }: Place) {
  const t = useMessages()
  const { state } = page.saves
  return {
    progress: (field: string): FieldProps['status'] => {
      const saved = state(item.id, field)
      if (saved === undefined) return undefined
      return saved === 'pending'
        ? { kind: 'saving', label: t('gridSaving') }
        : { kind: 'error', text: saved.error }
    },
    edit: (
      field: string,
      label: string,
      editor: ReactNode,
    ): NonNullable<FieldProps['edit']> => ({
      label: t('formEdit', { field: label }),
      editing: editing.field === field,
      onEditingChange: (open) => {
        editing.onChange(open ? field : undefined)
      },
      editor,
    }),
  }
}

function StatusField({
  mentions,
  item,
  page,
  editing,
}: Place & {
  // The people that a formatted text can name.
  readonly mentions: WorkItemDetail['mentions']
}) {
  const t = useMessages()
  const { statuses, fields, people } = page.schema
  const { progress, edit } = useFieldState({ item, page, editing })
  // The status that a person chose, while its form is open.
  const [step, setStep] = useState<{
    status: WorkItemStatus
    form: WorkItemStepForm
  }>()
  const target: FieldProps['target'] = useRef(null)
  const { save, ask } = page.saves
  const status = statuses.find(({ id }) => id === item.status)
  function change(id: string | undefined) {
    const next = statuses.find((one) => one.id === id)
    if (next?.form) setStep({ status: next, form: next.form })
    else if (next)
      void save(
        [{ id: item.id, field: 'status' }],
        [{ id: item.id, patch: { status: next.id } }],
      )
  }
  // The item can change while the form is open. The person then sees its present values,
  // and a step from another status is no longer the same step.
  const now = step && statuses.find(({ id }) => id === step.status.id)?.form
  const moved = page.locked?.status === true || now?.from !== step?.form.from
  function present({ fields: asked, values }: WorkItemStepForm) {
    return new Map(
      asked.flatMap(({ id }) => {
        const known = fields.some((field) => field.id === id)
        const value = (known ? item.values : values).get(id)
        return value ? [[id, value] as const] : []
      }),
    )
  }
  return (
    <>
      <Field
        label={t('gridStatus')}
        emptyText={t('formEmpty')}
        target={target}
        status={progress('status')}
        edit={
          page.locked?.status === true
            ? undefined
            : edit(
                'status',
                t('gridStatus'),
                <ChoiceEditor
                  label={t('gridStatus')}
                  allowClear={false}
                  choices={statuses}
                  value={status?.id}
                  onChange={change}
                  onClose={() => {
                    editing.onChange(undefined)
                  }}
                />,
              )
        }
      >
        {status && (
          <Tag hue={status.hue} variant={status.variant}>
            {status.label}
          </Tag>
        )}
      </Field>
      {step && (
        <StepDialog
          status={step.status}
          form={now && !moved ? now : step.form}
          before={present(now && !moved ? now : step.form)}
          moved={moved}
          returnFocus={target}
          page={page}
          people={people}
          mentions={mentions}
          onSubmit={(values) => {
            const { status: next, form } = step
            const patch = { status: next.id, from: form.from, values }
            return ask(
              [{ id: item.id, field: 'status' }],
              [{ id: item.id, patch }],
            )
          }}
          onClose={() => {
            setStep(undefined)
          }}
        />
      )}
    </>
  )
}

// Some fields of an item under one title. The longer texts are not here.
export function FieldSection({
  title,
  fields,
  status,
  item,
  page,
  editing,
}: Place & {
  readonly title: string
  readonly fields: readonly WorkItemField[]
  // Where the status stands, before the fields.
  readonly status?: Pick<WorkItemDetail, 'mentions'>
}) {
  const t = useMessages()
  const { people } = page.schema
  const reading = useFieldReading(page.today, people)
  const { progress, edit } = useFieldState({ item, page, editing })
  function show(field: WorkItemField) {
    const { id, name, readOnly } = field
    const value = item.values.get(id)
    const kind = kindOf(field.type)
    const common = {
      label: name,
      emptyText: t('formEmpty'),
      status: progress(id),
      edit:
        readOnly === true
          ? undefined
          : {
              ...edit(
                id,
                name,
                kind.editor({
                  field,
                  value,
                  page,
                  people,
                  onChange: (next) => {
                    const patch = { values: new Map([[id, next]]) }
                    void page.saves.save(
                      [{ id: item.id, field: id }],
                      [{ id: item.id, patch }],
                    )
                  },
                  onClose: () => {
                    editing.onChange(undefined)
                  },
                }),
              ),
              via: kind.follows ? ('button' as const) : ('value' as const),
            },
    }
    const display = kind.display(value, reading)
    const shown = display && drawn(display)
    return kind.place === 'lines' ? (
      <Field key={id} {...common} multiline>
        {typeof shown === 'string' ? shown : ''}
      </Field>
    ) : (
      <Field key={id} {...common}>
        {shown}
      </Field>
    )
  }
  const short = fields.filter(isShort)
  const wide = fields.filter(isWide)
  if (!status && short.length + wide.length === 0) return null
  return (
    <ItemSection title={title}>
      {(status !== undefined || short.length > 0) && (
        <FieldList columns={2}>
          {status && (
            <StatusField
              item={item}
              page={page}
              editing={editing}
              mentions={status.mentions}
            />
          )}
          {short.map(show)}
        </FieldList>
      )}
      {wide.length > 0 && <FieldList>{wide.map(show)}</FieldList>}
    </ItemSection>
  )
}
