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
  WorkItemChange,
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

export function WorkItemFields({
  item,
  page,
  mentions,
}: {
  item: Pick<WorkItem, 'id' | 'status' | 'values'>
  page: FieldsPage
  // The people that a formatted text can name.
  mentions: WorkItemDetail['mentions']
}) {
  const t = useMessages()
  const { statuses, fields, people } = page.schema
  const reading = useFieldReading(page.today, people)
  const [active, setActive] = useState<string>()
  // The status that a person chose, while its form is open.
  const [step, setStep] = useState<{
    status: WorkItemStatus
    form: WorkItemStepForm
  }>()
  const statusField: FieldProps['target'] = useRef(null)
  const { save, ask, state } = page.saves
  const empty = t('formEmpty')
  const status = statuses.find(({ id }) => id === item.status)
  function send(field: string, patch: WorkItemChange['patch']) {
    void save([{ id: item.id, field }], [{ id: item.id, patch }])
  }
  function changeStatus(id: string | undefined) {
    const next = statuses.find((one) => one.id === id)
    if (next?.form) setStep({ status: next, form: next.form })
    else if (next) send('status', { status: next.id })
  }
  // The item can change while the form is open. The person then sees its present values,
  // and a step from another status is no longer the same step.
  const now = step && statuses.find(({ id }) => id === step.status.id)?.form
  const moved = now?.from !== step?.form.from
  function present({ fields: asked, values }: WorkItemStepForm) {
    return new Map(
      asked.flatMap(({ id }) => {
        const known = fields.some((field) => field.id === id)
        const value = (known ? item.values : values).get(id)
        return value ? [[id, value] as const] : []
      }),
    )
  }
  function close() {
    setActive(undefined)
  }
  function progress(field: string): FieldProps['status'] {
    const saved = state(item.id, field)
    if (saved === undefined) return undefined
    return saved === 'pending'
      ? { kind: 'saving', label: t('gridSaving') }
      : { kind: 'error', text: saved.error }
  }
  function edit(
    field: string,
    label: string,
    editor: ReactNode,
  ): NonNullable<FieldProps['edit']> {
    return {
      label: t('formEdit', { field: label }),
      editing: active === field,
      onEditingChange: (editing) => {
        setActive(editing ? field : undefined)
      },
      editor,
    }
  }
  function show(field: WorkItemField) {
    const { id, name, readOnly } = field
    const value = item.values.get(id)
    const kind = kindOf(field.type)
    const common = {
      label: name,
      emptyText: empty,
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
                    send(id, { values: new Map([[id, next]]) })
                  },
                  onClose: close,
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
  return (
    <ItemSection title={t('drawerSummary')}>
      <FieldList columns={2}>
        <Field
          label={t('gridStatus')}
          emptyText={empty}
          target={statusField}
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
                    onChange={changeStatus}
                    onClose={close}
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
        {fields.filter(isShort).map(show)}
      </FieldList>
      <FieldList>{fields.filter(isWide).map(show)}</FieldList>
      {step && (
        <StepDialog
          status={step.status}
          form={now && !moved ? now : step.form}
          before={present(now && !moved ? now : step.form)}
          moved={moved}
          returnFocus={statusField}
          page={page}
          people={people}
          mentions={mentions}
          onSubmit={(values) => {
            const { status, form } = step
            const patch = { status: status.id, from: form.from, values }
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
    </ItemSection>
  )
}
