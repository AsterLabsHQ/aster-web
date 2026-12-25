import type { WorkItemValue } from '../types'
import { ChoiceControl, ChoiceEditor, flagsOf } from './choices'
import {
  common,
  everything,
  type FieldControlProps,
  type FieldEditorProps,
  type FieldKind,
  type Translate,
} from './kind'
import { useMessages } from '@aster/i18n/work-items'

function choiceOf(value: WorkItemValue | undefined, t: Translate) {
  if (value?.kind !== 'flag') return
  const flags = flagsOf(t)
  return value.on ? flags.on : flags.off
}

function choose(id: string): WorkItemValue {
  return { kind: 'flag', on: id === 'on' }
}

function FlagEditor({
  props: { field, value, onChange, onClose },
}: {
  props: FieldEditorProps
}) {
  const t = useMessages()
  const { on, off } = flagsOf(t)
  return (
    <ChoiceEditor
      label={field.name}
      allowClear={field.required !== true}
      choices={[on, off]}
      value={choiceOf(value, t)?.id}
      onChange={(id) => {
        onChange(id === undefined ? undefined : choose(id))
      }}
      onClose={onClose}
    />
  )
}

function FlagControl({ props }: { props: FieldControlProps }) {
  const t = useMessages()
  const { on, off } = flagsOf(t)
  return (
    <ChoiceControl
      props={props}
      choices={[on, off]}
      value={choiceOf(props.value, t)?.id}
      choose={choose}
    />
  )
}

// A yes, a no, or nothing said.
export function flagKind(): FieldKind {
  return {
    ...common,
    icon: 'SquareCheck',
    place: 'short',
    display: (value, { t }) => {
      const choice = choiceOf(value, t)
      return choice && { kind: 'flag', on: choice.id === 'on', choice }
    },
    queries: ({ id, name }, { t }) => {
      const { on, off } = flagsOf(t)
      return [
        {
          ...everything,
          id,
          label: name,
          type: {
            kind: 'options',
            multiple: false,
            options: [on, off].map((choice) => ({ kind: 'option', ...choice })),
          },
        },
      ]
    },
    column: {
      width: 96,
      edit: ({ id, required }, { t }) => {
        const { on, off } = flagsOf(t)
        return {
          kind: 'options',
          choices: [on, off],
          allowClear: required !== true,
          value: ({ values }) => {
            const value = values.get(id)
            if (value?.kind !== 'flag') return null
            return value.on ? 'on' : 'off'
          },
        }
      },
      value: (cell) =>
        cell.kind === 'options-single' && cell.value !== null
          ? choose(cell.value)
          : undefined,
    },
    editor: (props) => <FlagEditor props={props} />,
    control: (props) => <FlagControl props={props} />,
  }
}
