import type { RecordCreateForm } from '../record/api'

export type LineForm = NonNullable<RecordCreateForm['businessLine']>
export type LineChoice = { readonly id: string; readonly label: string } | null

// A branch may repeat another branch's name.
function lineOptions(form: LineForm) {
  const paths = new Map<string, string>()
  return form.options.map(({ id, name, parentId }) => {
    const parent = parentId === undefined ? undefined : paths.get(parentId)
    const label = parent === undefined ? name : parent + ' / ' + name
    paths.set(id, label)
    return { kind: 'option' as const, id, label }
  })
}

export function lineState(
  form: LineForm | undefined,
  choice: LineChoice | undefined,
  required: boolean,
) {
  const visible = form !== undefined && form.createMode !== 'hidden'
  const items = visible ? lineOptions(form) : []
  const value = choice === undefined ? form?.defaultBusinessLineId : choice?.id
  const picked = items.find((item) => item.id === value)
  const lost =
    choice !== undefined && (!visible || (choice !== null && !picked))
  const issue = form?.defaultIssue !== undefined && choice === undefined
  const missing = visible && required && !picked
  return { visible, items, picked, lost, issue, missing }
}

// Never send a workflow override. The server selects it after applying defaults.
export function lineChange(
  form: LineForm | undefined,
  choice: LineChoice | undefined,
) {
  if (!form || (form.assignmentOnly && !choice)) return {}
  const revision = {
    expectedBusinessLineDirectoryRevision: form.directoryRevision,
  }
  if (choice === undefined || form.createMode === 'hidden') return revision
  if (choice) return { ...revision, businessLineId: choice.id }
  return form.defaultBusinessLineId !== undefined ||
    form.defaultIssue !== undefined
    ? { ...revision, skipBusinessLineDefault: true as const }
    : revision
}
