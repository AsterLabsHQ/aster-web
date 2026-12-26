import { expect, type Page } from '@playwright/test'
import { members, record } from './records'

const field = (id: string, name: string, kind: string, more: object = {}) => ({
  id,
  key: id,
  name,
  kind,
  readOnly: false,
  ...more,
})
type FormField = {
  readonly id: string
  readonly key: string
  readonly name: string
  readonly kind: string
  readonly readOnly: boolean
  readonly required?: boolean
}
const form = (typeId: string, fields: readonly FormField[], more = {}) => ({
  typeId,
  context: 'create',
  configRevision: 7,
  requiredRoleIds: [],
  canAssignRoles: false,
  fields,
  ...more,
})
export const createForms = {
  story: form(
    'story',
    [
      field('area', 'Area', 'select', {
        required: true,
        options: [
          { id: 'web', label: 'Web', color: 'purple' },
          { id: 'api', label: 'API' },
        ],
        defaultValue: 'web',
      }),
      field('urgent', 'Urgent', 'boolean'),
      field('reason', 'Reason', 'text', {
        requiredWhen: { fieldId: 'urgent', equals: true },
      }),
      field('period', 'Period', 'date_range'),
      field('effort', 'Effort', 'number', { defaultValue: 3 }),
      field('notes', 'Notes', 'rich_text'),
      field('score', 'Score', 'formula', {
        formula: { expression: 'effort', resultKind: 'number' },
      }),
      field('files', 'Files', 'attachment'),
    ],
    { conditionValues: { urgent: false } },
  ),
  task: form('task', []),
}

type Body = {
  typeId: string
  title: string
  expectedConfigRevision: number
  values?: Record<string, unknown>
}
type CreateForm = Omit<
  typeof createForms.story,
  'fields' | 'requiredRoleIds'
> & {
  fields: readonly FormField[]
  requiredRoleIds: readonly string[]
  roleDefinitions?: readonly { id: string; key: string; name: string }[]
}

// The part of the server that makes an item.
export async function serveCreating(page: Page) {
  const state = {
    forms: { ...createForms } as Record<'story' | 'task', CreateForm>,
    // The forms cannot be read.
    unread: false,
    // What the page asked for, with the key of each attempt.
    seen: [] as { body: Body; key: string | undefined }[],
    // Answers the next attempt with this error.
    refuse: undefined as { status: number; code: string } | undefined,
    // While this is set, attempts wait for their answer.
    held: false,
  }
  const base = '/open/v1/projects/apollo'
  await page.route(base + '/members', (route) =>
    route.fulfill({ json: { items: members } }),
  )
  for (const type of ['story', 'task'] as const)
    await page.route(base + '/record-types/' + type + '/create-form', (route) =>
      route.fulfill(
        state.unread ? { status: 503 } : { json: state.forms[type] },
      ),
    )
  await page.route(base + '/records', async (route) => {
    const body = route.request().postDataJSON() as Body
    state.seen.push({ body, key: route.request().headers()['idempotency-key'] })
    const { refuse } = state
    state.refuse = undefined
    await expect.poll(() => state.held).toBe(false)
    if (refuse) {
      await route.fulfill({
        status: refuse.status,
        json: { code: refuse.code, message: '' },
      })
      return
    }
    await route.fulfill({
      status: 201,
      json: { ...record, typeId: body.typeId, title: body.title },
    })
  })
  return state
}
