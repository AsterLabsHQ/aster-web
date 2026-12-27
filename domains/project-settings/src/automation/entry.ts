import type { Message, useMessages } from '@aster/i18n/automation'
import type { Deferred } from '@aster/platform'
import type { IconName } from '@aster/ui/icons'
import type { ComponentType } from 'react'
import type { AutomationDefinition, Context, Step, Trigger } from './port'

export type Text = ReturnType<typeof useMessages>

type PartProps<Value> = {
  readonly context: Context
  readonly value: Value
  readonly onChange: (next: Value) => void
  readonly disabled: boolean
  readonly showErrors: boolean
}
export type TriggerProps = PartProps<Trigger>
export type StepProps = PartProps<Step>

export type Entry<Id, Value> = {
  readonly id: Id
  readonly label: Message
  readonly icon: IconName
  readonly form: Deferred<ComponentType<PartProps<Value>>>
  readonly maxOne?: true
  readonly unavailable?: (context: Context) => Message | undefined
  readonly start: (context: Context) => Value
  readonly read: (value: Value, context: Context) => Value | undefined
  readonly write: (value: Value, context: Context) => Value
  readonly problem: (value: Value, context: Context) => Message | undefined
  readonly line: (
    t: Text,
    definition: AutomationDefinition,
    value: Value,
  ) => string
}

// A supported event or step can still have settings its form cannot show.
export function onlyKeys<T extends object>(
  value: T,
  keys: readonly (keyof T)[],
) {
  const allowed = new Set<string | number | symbol>(keys)
  return Object.keys(value).every((key) => allowed.has(key))
}
