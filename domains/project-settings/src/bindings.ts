import type {
  Definition,
  FlowNode,
  Form,
  FormTab,
  ItemType,
  Move,
  Workflow,
} from './api'

type Layout = NonNullable<Form['detailLayout']>

// The fields of the type, in its order.
export function fieldsOf({ fields }: Definition, type: ItemType) {
  const known = new Map(fields.map((field) => [field.id, field]))
  return type.fieldBindings.flatMap(({ fieldId }) => {
    const field = known.get(fieldId)
    return field ? [field] : []
  })
}

export function usersOf({ types }: Definition, fieldId: string) {
  return types.filter(({ fieldBindings }) =>
    fieldBindings.some((binding) => binding.fieldId === fieldId),
  )
}

function bind(type: ItemType, fieldId: string, used: boolean): ItemType {
  const bound = type.fieldBindings.some((one) => one.fieldId === fieldId)
  if (bound === used) return type
  return {
    ...type,
    fieldBindings: used
      ? [...type.fieldBindings, { fieldId }]
      : type.fieldBindings.filter((one) => one.fieldId !== fieldId),
  }
}

// Puts the field at the end of the tab. Every group has a name, so the first one takes that
// of its tab.
function append(tab: FormTab, fieldId: string): FormTab {
  const last = tab.groups.at(-1)
  return {
    ...tab,
    groups: last
      ? tab.groups.with(-1, { ...last, fieldIds: [...last.fieldIds, fieldId] })
      : [{ id: fieldId, name: tab.name, fieldIds: [fieldId] }],
  }
}

function without(tab: FormTab, fieldId: string): FormTab {
  return {
    ...tab,
    groups: tab.groups
      .map((group) => ({
        ...group,
        fieldIds: group.fieldIds.filter((id) => id !== fieldId),
      }))
      .filter(({ fieldIds }) => fieldIds.length > 0),
  }
}

// Each field of the form stands in exactly one group of one tab. The server takes no empty
// groups, and no tab without a group unless it shows related items.
function place(
  layout: Layout,
  fieldId: string,
  used: boolean,
): Layout | undefined {
  const { tabs } = layout
  if (used) {
    const target = tabs.find(({ groups }) => groups.length > 0) ?? tabs.at(0)
    return {
      ...layout,
      tabs: tabs.map((tab) => (tab === target ? append(tab, fieldId) : tab)),
    }
  }
  const rest = tabs
    .map((tab) => without(tab, fieldId))
    .filter((tab) => tab.groups.length > 0 || tab.relatedViews !== undefined)
  return rest.length > 0 ? { ...layout, tabs: rest } : undefined
}

// The form without the fields that its type no longer has.
export function fitFields(form: Form, { fieldBindings }: ItemType): Form {
  const bound = new Set(fieldBindings.map(({ fieldId }) => fieldId))
  return form.fields.reduce(
    (kept, { fieldId }) =>
      bound.has(fieldId) ? kept : show(kept, fieldId, false),
    form,
  )
}

// A form names its fields. Without this, a new field would never appear on the page of an
// item. The forms for a new item and for a step ask only for what somebody chose there.
function show(form: Form, fieldId: string, used: boolean): Form {
  const shown = form.fields.some((one) => one.fieldId === fieldId)
  if (shown === used || (used && form.context !== 'detail')) return form
  const { detailLayout, ...rest } = form
  const layout = detailLayout && place(detailLayout, fieldId, used)
  return {
    ...rest,
    fields: used
      ? [...form.fields, { fieldId }]
      : form.fields.filter((one) => one.fieldId !== fieldId),
    ...(layout && { detailLayout: layout }),
  }
}

// Gives the field to exactly these types. A type that keeps it also keeps its forms: somebody
// may have left the field out of one on purpose.
export function giveTo(
  definition: Definition,
  fieldId: string,
  typeIds: ReadonlySet<string>,
): Definition {
  const before = new Set(usersOf(definition, fieldId).map(({ id }) => id))
  return {
    ...definition,
    types: definition.types.map((type) =>
      bind(type, fieldId, typeIds.has(type.id)),
    ),
    forms: definition.forms.map((form) => {
      const used = typeIds.has(form.typeId)
      return used === before.has(form.typeId) ? form : show(form, fieldId, used)
    }),
  }
}

// A form can belong to a move or to the end of a node.
export function withForms(
  workflow: Workflow,
  rewrite: (at: Move | FlowNode) => string | undefined,
): Workflow {
  function change<At extends Move | FlowNode>(at: At): At {
    const { formId, ...rest } = at
    const next = rewrite(at)
    if (next === formId) return at
    return { ...rest, ...(next !== undefined && { formId: next }) } as At
  }
  const { nodeFlow } = workflow
  return {
    ...workflow,
    transitions: workflow.transitions.map(change),
    ...(nodeFlow && {
      nodeFlow: { ...nodeFlow, nodes: nodeFlow.nodes.map(change) },
    }),
  }
}

// No step asks for these forms any more.
export const withoutForms = (
  workflows: readonly Workflow[],
  formIds: ReadonlySet<string>,
) =>
  workflows.map((workflow) =>
    withForms(workflow, ({ formId }) =>
      formId !== undefined && formIds.has(formId) ? undefined : formId,
    ),
  )
