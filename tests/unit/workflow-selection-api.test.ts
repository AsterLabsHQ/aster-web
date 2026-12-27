import { connectDefinition } from '@aster/transport/definition'
import { afterEach, expect, it, vi } from 'vitest'
import { openProjectSettings } from '../../apps/web/src/server/project-settings'
import { issueText } from '../../domains/project-settings/src/publish/texts'
import { refusalText } from '../../domains/project-settings/src/refusal-text'

const empty = {
  fields: [],
  forms: [],
  roles: [],
  relations: [],
  workflows: [],
  types: [],
}
const signal = new AbortController().signal

afterEach(() => {
  vi.unstubAllGlobals()
})

it('reports the same workflow refusals on save and publish without showing server text', async () => {
  const api = openProjectSettings({
    token: () => 'csrf',
    guard: (answer) => answer,
    checkRights: () => Promise.resolve(),
  })
  const draft = { revision: 1, projectRevision: 2, definition: empty }
  const settings = {
    projectRevision: 2,
    draft,
    published: { revision: 2, definition: empty },
  }
  for (const [code, reason, text] of [
    ['invalid_workflow_selection_rule', 'invalidWorkflowRule', 'issueRule'],
    [
      'invalid_workflow_selection_condition',
      'invalidWorkflowCondition',
      'issueWorkflowCondition',
    ],
  ] as const) {
    vi.stubGlobal('fetch', () =>
      Promise.resolve(
        Response.json({ code, message: 'Server response' }, { status: 400 }),
      ),
    )
    expect(await api.save('apollo', settings, empty)).toBe(reason)
    expect(refusalText((...[key]) => key, reason)).toBe(text)
    expect(issueText((...[key]) => key, { code })).toBe(text)
  }
})

it('keeps unedited rule data and rejects invalid changes before sending', async () => {
  const input = (...workflowSelectionRules: object[]) => ({
    revision: 1,
    baseProjectRevision: 2,
    configuration: {
      ...empty,
      types: [
        {
          id: 'task',
          key: 'task',
          name: 'Task',
          fieldBindings: [],
          roleIds: [],
          workflowIds: ['fast'],
          defaultWorkflowId: 'fast',
          workflowSelectionRules,
        },
      ],
    },
  })
  const publicField = { fieldId: 'urgent', equals: true, extra: { version: 1 } }
  const rule = {
    id: 'quick',
    workflowId: 'fast',
    conditions: [publicField],
    metadata: 3,
  }
  const answer = input(rule, {
    id: 'business',
    workflowId: 'fast',
    businessLineKey: 'shop',
  })
  const fetch = vi.fn(() => Promise.resolve(Response.json(answer)))
  vi.stubGlobal('fetch', fetch)
  const api = connectDefinition(() => 'csrf')
  expect(await api.readDraft('apollo', signal)).toEqual(answer)
  for (const invalid of [
    input(rule, rule),
    input({ ...rule, conditions: [] }),
    input({ ...rule, conditions: [publicField, publicField] }),
    input({ ...rule, conditions: [{ fieldId: 'urgent', equals: 1 }] }),
    input({ ...rule, businessLineKey: 1 }),
    input({ ...rule, workflowId: '' }),
  ]) {
    await expect(api.saveDraft('apollo', invalid)).rejects.toThrow(
      'TRANSPORT_BODY',
    )
  }
  expect(fetch).toHaveBeenCalledTimes(1)
})

it('rejects an ambiguous or incomplete directory and discards unknown response fields', async () => {
  const item = {
    id: 'shop',
    name: 'Shop',
    active: true,
    effectiveActive: true,
    position: 0,
  }
  const api = connectDefinition(() => 'csrf')
  const read = (items: object[]) => {
    vi.stubGlobal('fetch', () =>
      Promise.resolve(Response.json({ revision: 0, items })),
    )
    return api.readBusinessLines('apollo', signal)
  }
  await expect(read([{ ...item, ignored: true }])).resolves.toEqual({
    revision: 0,
    items: [item],
  })
  await expect(read([item, item])).rejects.toThrow()
  await expect(read([{ ...item, parentId: 'gone' }])).rejects.toThrow()
  await expect(read([{ ...item, routingKey: false }])).rejects.toThrow()
  await expect(read([{ ...item, position: 1_000_001 }])).rejects.toThrow()
})
