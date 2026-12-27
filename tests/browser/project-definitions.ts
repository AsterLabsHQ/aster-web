import { expect, type Page } from '@playwright/test'
import { member as me, projects, types } from './session'

type Bag = Record<string, unknown>
type Configuration = {
  fields: (Bag & {
    id: string
    name: string
    options?: (Bag & { id: string; label: string })[]
  })[]
  types: (Bag & {
    id: string
    fieldBindings: { fieldId: string }[]
    workflowIds: string[]
  })[]
  forms: (Bag & { id: string; fields: { fieldId: string }[] })[]
  relations: Bag[]
  workflows: (Bag & {
    id: string
    name: string
    transitions: Bag[]
    nodeFlow?: Bag & {
      edges?: Bag[]
      nodes: (Bag & { conclusion?: Bag & { options: { id: string }[] } })[]
    }
  })[]
} & Bag

type Release = Bag & { revision: number }

export const start: Configuration = {
  types: [
    {
      id: 'story',
      key: 'story',
      name: 'Story',
      color: 'blue',
      fieldBindings: [],
      roleIds: ['owner'],
      workflowIds: ['default'],
      defaultWorkflowId: 'default',
    },
    {
      id: 'task',
      key: 'task',
      name: 'Task',
      isTask: true,
      roleIds: [],
      workflowIds: [],
      fieldBindings: [{ fieldId: 'size' }],
    },
  ],
  fields: [
    {
      id: 'size',
      key: 'size',
      name: 'Size',
      kind: 'number',
      numberFormat: { unit: 'points', decimals: 1 },
    },
    {
      id: 'sum',
      key: 'sum',
      name: 'Total',
      kind: 'formula',
      formula: {
        resultKind: 'number',
        expression: { op: 'literal', kind: 'number', value: '12.50' },
      },
    },
  ],
  roles: [{ id: 'owner', key: 'owner', name: 'Owner' }],
  relations: [],
  workflows: [
    {
      id: 'default',
      key: 'default',
      name: 'Default',
      initialStatusId: 'open',
      statuses: [
        { id: 'open', name: 'Open', category: 'todo', color: 'brown' },
        { id: 'closed', name: 'Closed', category: 'done' },
      ],
      transitions: [
        { from: 'open', to: 'closed', roleIds: ['owner'] },
        { from: 'closed', to: 'open' },
      ],
    },
  ],
  forms: [
    {
      id: 'story-page',
      key: 'story-page',
      name: 'Story',
      typeId: 'story',
      context: 'detail',
      fields: [],
    },
  ],
}

export const stories = {
  id: 'stories',
  typeId: 'story',
  name: 'Stories',
  hidden: false,
  defaultViewId: 'main',
}

// Keeps the configuration of one project in the way of the server.
export async function serveDefinition(page: Page) {
  const root = '/open/v1/projects/apollo/'
  const state = {
    project: 3,
    revision: 0,
    base: 3,
    // The versions, the newest first.
    releases: [
      { revision: 3, publishedAt: '2026-12-01T09:30:00Z' },
    ] as Release[],
    draft: structuredClone(start),
    published: structuredClone(start),
    issues: [] as Bag[],
    noChanges: false,
    hash: 'first-look',
    restored: [] as (string | undefined)[],
    compared: [] as Bag[],
    upgraded: false,
    modules: [stories] as Bag[],
    permissionGroups: [] as Bag[],
    businessLines: [] as Bag[],
  }
  const draft = () => ({
    projectId: 'apollo',
    revision: state.revision,
    baseProjectRevision: state.base,
    configuration: { ...state.draft, revision: state.revision },
  })
  const summary = (release: Release | undefined) => ({
    ...release,
    isCurrent: release === state.releases[0],
  })
  const conflict = (code: string) => ({
    status: 409,
    json: { code, message: '' },
  })
  await page.route(root + 'workspace', (route) =>
    route.fulfill({
      json: {
        project: projects[0],
        role: 'admin',
        types,
        modules: [],
        relations: [],
        configRevision: state.project,
      },
    }),
  )
  await page.route(root + 'permission-groups', (route) =>
    route.fulfill({ json: { items: state.permissionGroups } }),
  )
  await page.route(root + 'business-lines', (route) =>
    route.fulfill({ json: { revision: 1, items: state.businessLines } }),
  )
  await page.route(root + 'configuration', async (route) => {
    const request = route.request()
    if (request.method() === 'PUT') {
      const body = request.postDataJSON() as {
        revision: number
        modules: Bag[]
      }
      if (body.revision !== state.project) {
        await route.fulfill(conflict('stale_config_revision'))
        return
      }
      state.project += 1
      state.modules = body.modules
    }
    await route.fulfill({
      json: { revision: state.project, modules: state.modules, types: [] },
    })
  })
  await page.route(root + 'definition-releases?*', (route) => {
    const query = new URL(route.request().url()).searchParams
    const before = Number(query.get('beforeRevision') ?? Infinity)
    const older = state.releases.filter(({ revision }) => revision < before)
    const items = older.slice(0, Number(query.get('limit')))
    return route.fulfill({
      json: {
        items: items.map(summary),
        ...(items.length < older.length && {
          nextBeforeRevision: items.at(-1)?.revision,
        }),
      },
    })
  })
  await page.route(root + 'definition-releases/*', async (route) => {
    const request = route.request()
    if (request.method() === 'POST') {
      state.draft = structuredClone(state.published)
      state.revision += 1
      state.restored.push(/\d+(?=:restore)/.exec(request.url())?.[0])
      await route.fulfill({ json: draft() })
      return
    }
    await route.fulfill({
      json: { ...summary(state.releases[0]), configuration: state.published },
    })
  })
  await page.route(root + 'definition-releases:compare', (route) => {
    const comparison = route.request().postDataJSON() as Bag
    state.compared.push(comparison)
    return route.fulfill({
      json: {
        ...comparison,
        changes: [
          {
            kind: 'field',
            id: 'risk',
            name: 'Risk',
            action: 'added',
            after: {},
          },
          {
            kind: 'calendar',
            id: 'time',
            name: 'Planning',
            action: 'reordered',
          },
        ],
      },
    })
  })
  await page.route(
    root + 'definition-releases/*/workflow-upgrade?*',
    (route) => {
      const revision = Number(
        new URL(route.request().url()).pathname.split('/').at(-2),
      )
      const release = state.releases.find((one) => one.revision === revision)
      return route.fulfill({
        json: {
          definitionRevision: revision,
          state: release?.workflowUpgradeState,
          upgraded: 9,
          needsConfirmation: 2,
          completed: 0,
          items: [],
        },
      })
    },
  )
  await page.route(root + 'definition-draft', async (route) => {
    const request = route.request()
    if (request.method() === 'PUT') {
      expect(request.headers()['x-csrf-token']).toBe(me.csrfToken)
      const body = request.postDataJSON() as {
        revision: number
        baseProjectRevision: number
        configuration: Configuration
      }
      if (body.baseProjectRevision !== state.project) {
        await route.fulfill(conflict('stale_config_revision'))
        return
      }
      if (body.revision !== state.revision) {
        await route.fulfill(conflict('stale_project_definition_draft'))
        return
      }
      state.draft = body.configuration
      state.revision += 1
      state.base = state.project
    }
    await route.fulfill({ json: draft() })
  })
  await page.route(root + 'definition-draft:preview', (route) => {
    const { autoUpgradeUnfinished } = route.request().postDataJSON() as Bag
    return route.fulfill({
      json: {
        draftRevision: state.revision,
        baseProjectRevision: state.base,
        canPublish: state.issues.length === 0,
        changes: state.noChanges
          ? []
          : state.draft.fields
              .filter(({ id }) =>
                state.published.fields.every((o) => o.id !== id),
              )
              .map(({ id, name }) => ({
                kind: 'field',
                id,
                name,
                action: 'added',
              }))
              .concat({
                kind: 'type',
                id: 'story',
                name: 'Story',
                action: 'updated',
              }),
        affectedTypes: [
          { typeId: 'story', activeRecordCount: 11, archivedRecordCount: 1 },
        ],
        issues: state.issues,
        ...(autoUpgradeUnfinished === true && {
          workflowUpgrade: { eligible: 9, needsConfirmation: 2, completed: 0 },
        }),
        ...(state.issues.length === 0 && { previewHash: state.hash }),
      },
    })
  })
  await page.route(root + 'definition-draft:publish', async (route) => {
    const body = route.request().postDataJSON() as Bag
    if (body.previewHash !== state.hash) {
      await route.fulfill(conflict('stale_project_definition_preview'))
      return
    }
    state.project += 1
    state.releases.unshift({
      revision: state.project,
      publishedAt: '2026-12-02T09:30:00Z',
    })
    state.base = state.project
    state.published = structuredClone(state.draft)
    state.upgraded = body.autoUpgradeUnfinished === true
    await route.fulfill({ json: { revision: state.project } })
  })
  return state
}
