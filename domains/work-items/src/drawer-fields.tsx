import type { GridOptionChoice } from '@aster/grid'
import { useMessages } from '@aster/i18n'
import {
  Field,
  FieldList,
  Inline,
  ItemSection,
  SearchSelect,
  Tag,
  TextEdit,
  TextLink,
  type FieldProps,
} from '@aster/ui'
import { useRef, useState, type ReactNode } from 'react'
import { PersonAvatar } from './comments'
import { useDateTexts } from './dates'
import {
  DatesEditor,
  OptionsEditor,
  TagsEditor,
  PeopleEditor,
  PersonEditor,
  toChoice,
  type EditorPage,
} from './field-editors'
import { isFormatted, toTag, useFieldTexts } from './field-kinds'
import { usePersonOf } from './people'
import { usePickerLabels } from './picker-labels'
import type {
  WorkItem,
  WorkItemChange,
  WorkItemDetail,
  WorkItemField,
  WorkItemsSource,
  WorkItemStatus,
  WorkItemStepForm,
  WorkItemValue,
} from './types'
import { StepDialog } from './step-form'
import type { Saves } from './use-saves'
import { datesOf, flagOf, idsOf, idsValue, textOf, textValue } from './values'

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
  switch (type.kind) {
    case 'number':
    case 'date':
    case 'flag':
      return true
    case 'options':
    case 'person':
      return !type.multiple
    case 'text':
    case 'tags':
    case 'dateRange':
      return false
  }
}

function isLong({ type }: WorkItemField) {
  return type.kind === 'text' && type.format === 'paragraphs'
}

function isLink({ type }: WorkItemField) {
  return type.kind === 'text' && type.format === 'link'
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
  const texts = useDateTexts(page.today)
  const { flags, amount, validate } = useFieldTexts()
  const { labels: picker } = usePickerLabels()
  const { statuses, fields, people } = page.schema
  const personOf = usePersonOf(people)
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
  function close(open: boolean) {
    if (!open) setActive(undefined)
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
  function single(
    label: string,
    choices: readonly GridOptionChoice[],
    value: GridOptionChoice | undefined,
    allowClear: boolean,
    onChange: (id: string | undefined) => void,
  ) {
    return (
      <SearchSelect
        defaultOpen
        restoreFocus={false}
        onOpenChange={close}
        label={label}
        labelHidden
        placeholder={empty}
        items={choices.map(toChoice)}
        labels={picker}
        value={value ? toChoice(value) : null}
        onValueChange={(choice) => {
          if ((choice || allowClear) && choice?.id !== value?.id)
            onChange(choice?.id)
        }}
        allowClear={allowClear}
      />
    )
  }
  function content(field: WorkItemField): {
    readonly shown: ReactNode
    readonly editor: ReactNode
  } {
    const { id, name, type, required } = field
    const allowClear = required !== true
    const shared = {
      label: name,
      allowClear,
      onChange: (value: WorkItemValue | undefined) => {
        send(id, { values: new Map([[id, value]]) })
      },
      onOpenChange: close,
    }
    switch (type.kind) {
      case 'text':
      case 'number': {
        const value = textOf(item, id)
        return {
          shown:
            value === '' ? undefined : isLink(field) ? (
              <TextLink href={value}>{value}</TextLink>
            ) : (
              amount(field.type, value)
            ),
          editor: (
            <TextEdit
              multiline={isLong(field)}
              label={name}
              value={value}
              validate={validate(field)}
              onCommit={(next) => {
                // Only a long text may begin with a space.
                const text = next.trim()
                const kept = text !== '' && isLong(field) ? next : text
                if (kept !== value) shared.onChange(textValue(kept))
              }}
              onClose={() => {
                setActive(undefined)
              }}
            />
          ),
        }
      }
      case 'options': {
        const ids = idsOf(item, id)
        const chosen = type.options.filter((one) => ids.includes(one.id))
        return {
          shown: chosen.length > 0 ? <Tags options={chosen} /> : undefined,
          editor: type.multiple ? (
            <OptionsEditor
              label={name}
              allowClear={allowClear}
              choices={type.options}
              value={chosen}
              onChange={shared.onChange}
              onOpenChange={close}
            />
          ) : (
            single(name, type.options, chosen[0], allowClear, (choice) => {
              shared.onChange(idsValue(choice === undefined ? [] : [choice]))
            })
          ),
        }
      }
      case 'tags': {
        const words = idsOf(item, id)
        return {
          shown:
            words.length > 0 ? <Tags options={words.map(toTag)} /> : undefined,
          editor: (
            <TagsEditor
              label={name}
              allowClear={allowClear}
              value={words}
              onChange={shared.onChange}
              onOpenChange={close}
            />
          ),
        }
      }
      case 'person': {
        const found = idsOf(item, id).flatMap((one) => personOf(one) ?? [])
        return {
          shown:
            found.length > 0 ? (
              <Inline className="items-center gap-2">
                {found.map((person) => (
                  <Inline key={person.id} className="items-center gap-1">
                    <PersonAvatar person={person} />
                    {person.label}
                  </Inline>
                ))}
              </Inline>
            ) : undefined,
          editor: type.multiple ? (
            <PeopleEditor
              label={name}
              allowClear={allowClear}
              people={people}
              value={found}
              onChange={shared.onChange}
              onOpenChange={close}
            />
          ) : (
            <PersonEditor
              label={name}
              allowClear={allowClear}
              people={people}
              value={found[0]}
              onChange={shared.onChange}
              onOpenChange={close}
            />
          ),
        }
      }
      case 'date':
      case 'dateRange': {
        const dates = datesOf(item, id)
        const { start, end } = dates
        const text =
          type.kind === 'dateRange'
            ? texts.range(start, end)
            : start
              ? texts.date(start)
              : empty
        return {
          shown: (start ?? end) && text,
          editor: (
            <DatesEditor
              page={page}
              label={name}
              single={type.kind === 'date'}
              allowClear={allowClear}
              value={dates}
              onChange={shared.onChange}
              onClose={() => {
                setActive(undefined)
              }}
            >
              {text}
            </DatesEditor>
          ),
        }
      }
      case 'flag': {
        const on = flagOf(item, id)
        const choice = on === undefined ? undefined : on ? flags.on : flags.off
        return {
          shown: choice?.label,
          editor: single(
            name,
            [flags.on, flags.off],
            choice,
            allowClear,
            (next) => {
              shared.onChange(
                next === undefined
                  ? undefined
                  : { kind: 'flag', on: next === flags.on.id },
              )
            },
          ),
        }
      }
    }
  }
  function show(field: WorkItemField) {
    const { id, name, readOnly } = field
    const { shown, editor } = content(field)
    const common = {
      label: name,
      emptyText: empty,
      status: progress(id),
      edit:
        readOnly === true
          ? undefined
          : {
              ...edit(id, name, editor),
              // A press on a link opens the link.
              via: isLink(field) ? ('button' as const) : ('value' as const),
            },
    }
    return isLong(field) ? (
      <Field key={id} {...common} multiline>
        {textOf(item, id)}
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
                  single(
                    t('gridStatus'),
                    statuses,
                    status,
                    false,
                    changeStatus,
                  ),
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
      <FieldList>
        {fields
          .filter((field) => !isShort(field) && !isFormatted(field.type))
          .map(show)}
      </FieldList>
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
