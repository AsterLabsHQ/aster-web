import type { Definition, ItemType } from '../api'
import { keyOf } from '../new-key'
import { fieldsOf } from './edit'
import { kindOfType, type TypeKind } from './kinds'

// What a person enters about a type.
export type TypeValues = {
  readonly name: string
  readonly kind: TypeKind
  // People can make new items of it.
  readonly offered: boolean
  readonly fieldIds: readonly string[]
  // The one that new items use. Empty when the type has none of its own.
  readonly workflowId: string
}

export function valuesOf(
  definition: Definition,
  type: ItemType | undefined,
): TypeValues {
  return type
    ? {
        name: type.name,
        kind: kindOfType(type),
        offered: type.disabled !== true,
        fieldIds: fieldsOf(definition, type.id).map(({ id }) => id),
        workflowId: type.defaultWorkflowId ?? '',
      }
    : { name: '', kind: 'item', offered: true, fieldIds: [], workflowId: '' }
}

// The type as it goes into the configuration. What this form does not know stays.
export function typeOf(
  { name, kind, offered, workflowId }: TypeValues,
  before: ItemType | undefined,
  newId: () => string,
): ItemType {
  const id = before?.id ?? newId()
  const {
    isTask: _isTask,
    disabled: _disabled,
    defaultWorkflowId: _workflow,
    ...rest
  } = before ?? {
    id,
    key: keyOf('type', id),
    fieldBindings: [],
    roleIds: [],
    workflowIds: [],
  }
  // The server leaves out what does not hold. So does this, and nothing looks changed.
  return {
    ...rest,
    name: name.trim(),
    ...(kind === 'task' && { isTask: true }),
    ...(!offered && { disabled: true }),
    ...(workflowId !== '' && { defaultWorkflowId: workflowId }),
  }
}
