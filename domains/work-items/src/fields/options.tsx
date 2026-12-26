import { useMessages } from '@aster/i18n/work-items'
import type { GridOptionChoice } from '@aster/grid'
import { SearchSelect } from '@aster/ui'
import { usePickerLabels } from '../picker-labels'
import type { WorkItemFieldType } from '../types'
import { idsIn, idsValue } from '../values'
import { ChoiceControl, ChoiceEditor, toChoice, useDraft } from './choices'
import {
  common,
  everything,
  type FieldControlProps,
  type FieldEditorProps,
  type FieldKind,
} from './kind'

type Options = { options: readonly GridOptionChoice[] }

function OptionsEditor({
  props,
  options,
}: Options & { props: FieldEditorProps }) {
  const t = useMessages()
  const { labels } = usePickerLabels()
  const ids = idsIn(props.value)
  const choices = options.map(toChoice)
  const draft = useDraft(
    choices.filter(({ id }) => ids.includes(id)),
    props,
  )
  return (
    <SearchSelect
      defaultOpen
      restoreFocus={false}
      multiple
      label={props.field.name}
      labelHidden
      placeholder={t('formEmpty')}
      items={choices}
      labels={labels}
      error={draft.error}
      value={draft.value}
      onValueChange={draft.onValueChange}
      onOpenChange={draft.onOpenChange}
      allowClear={props.field.required !== true}
    />
  )
}

function OptionsControl({
  props: { field, label, error, focusRequest, value, onChange },
  options,
}: Options & { props: FieldControlProps }) {
  const t = useMessages()
  const { labels } = usePickerLabels()
  const ids = idsIn(value)
  const choices = options.map(toChoice)
  return (
    <SearchSelect
      label={label}
      error={error}
      focusRequest={focusRequest}
      multiple
      placeholder={t('formEmpty')}
      allowClear={field.required !== true}
      items={choices}
      labels={labels}
      value={choices.filter(({ id }) => ids.includes(id))}
      onValueChange={(next) => {
        onChange(idsValue(next.map(({ id }) => id)))
      }}
    />
  )
}

export function optionsKind({
  multiple,
  options,
}: Extract<WorkItemFieldType, { kind: 'options' }>): FieldKind {
  const choose = (id: string) => idsValue([id])
  return {
    ...common,
    icon: multiple ? 'Bookmark' : 'List',
    place: multiple ? 'row' : 'short',
    display: (value, { gone }) => {
      const ids = idsIn(value)
      const chosen =
        gone === undefined
          ? options.filter(({ id }) => ids.includes(id))
          : ids.map(
              (id) =>
                options.find((option) => option.id === id) ?? {
                  id,
                  label: gone,
                  hue: 'gray' as const,
                },
            )
      return chosen.length === 0
        ? undefined
        : { kind: 'options', options: chosen }
    },
    // An option that the field no longer has is no choice.
    tidy: (value) =>
      idsValue(
        idsIn(value).filter((id) => options.some((option) => option.id === id)),
      ),
    queries: ({ id, name }) => [
      {
        ...everything,
        id,
        label: name,
        type: {
          kind: 'options',
          multiple,
          // Filters can still find retired values and whole branches by their parent.
          options: options.map(({ id, label, hue, variant }) => ({
            kind: 'option',
            id,
            label,
            hue,
            variant,
          })),
        },
      },
    ],
    column: {
      width: multiple ? 220 : 108,
      edit: ({ id, required }) => {
        const shared = {
          kind: 'options' as const,
          choices: options,
          allowClear: required !== true,
        }
        return multiple
          ? {
              ...shared,
              multiple,
              value: ({ values }) => idsIn(values.get(id)),
            }
          : {
              ...shared,
              value: ({ values }) => idsIn(values.get(id))[0] ?? null,
            }
      },
    },
    editor: (props) =>
      multiple ? (
        <OptionsEditor props={props} options={options} />
      ) : (
        <ChoiceEditor
          label={props.field.name}
          allowClear={props.field.required !== true}
          choices={options}
          value={idsIn(props.value)[0]}
          onChange={(id) => {
            props.onChange(id === undefined ? undefined : choose(id))
          }}
          onClose={props.onClose}
        />
      ),
    control: (props) =>
      multiple ? (
        <OptionsControl props={props} options={options} />
      ) : (
        <ChoiceControl
          props={props}
          choices={options}
          value={idsIn(props.value)[0]}
          choose={choose}
        />
      ),
  }
}
