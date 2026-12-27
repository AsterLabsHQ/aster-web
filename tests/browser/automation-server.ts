import { expect, type Page } from '@playwright/test'
import type { components } from '../../packages/transport/src/contract'
import { serveDefinition } from './project-definitions'
import { members, recordId, serveRecord } from './records'
import { member, noContent } from './session'

type Rule = components['schemas']['AutomationRule']
type Write = Omit<Rule, 'id' | 'projectId' | 'revision' | 'updatedAt'> & {
  expectedRevision: number
}
const root = '/open/v1/projects/apollo/'
const rules = root + 'automation-rules'
const at = '2026-12-22T11:00:00Z'
const app = { id: 'worker', name: 'Story helper', automationAssign: true }
export const base: Rule = {
  id: 'sizing',
  projectId: 'apollo',
  revision: 7,
  updatedAt: at,
  name: 'Set story size',
  installationId: app.id,
  enabled: true,
  trigger: { eventType: 'work_item.created', typeId: 'story' },
  conditionMatch: 'all',
  conditions: [],
  actions: [{ kind: 'set_fields', values: { size: 5 } }],
}

export async function serveAutomation(
  page: Page,
  initial?: Rule,
  available = true,
) {
  const definition = await serveDefinition(page)
  // The draft does not offer Size on Story. The published definition does.
  definition.published.types[0]?.fieldBindings.push({ fieldId: 'size' })
  const state = {
    rule: initial,
    writes: [] as Write[],
    pauses: [] as unknown[],
    removed: [] as (string | null)[],
    definition,
  }
  await page.route(root + 'members', (route) =>
    route.fulfill({ json: { items: members } }),
  )
  await page.route(root + 'notification-channels', (route) =>
    route.fulfill({ json: { items: [] } }),
  )
  await page.route(root + 'automation-executors', (route) =>
    route.fulfill({ json: { items: available ? [app] : [] } }),
  )
  await page.route(root + 'automation-templates', (route) =>
    route.fulfill({ json: { configRevision: 3, items: [] } }),
  )
  await page.route(rules, (route) =>
    route.fulfill({
      json: { items: state.rule ? [state.rule] : [] },
    }),
  )
  await page.route(rules + '/*/runs?*', (route) =>
    route.fulfill({ json: { items: [] } }),
  )
  await page.route(rules + '/*', async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    const current = state.rule
    if (request.method() === 'GET') return route.fulfill({ json: current })
    expect(request.headers()['x-csrf-token']).toBe(member.csrfToken)
    if (request.method() === 'DELETE') {
      state.removed.push(url.searchParams.get('revision'))
      state.rule = undefined
      return noContent(route)
    }
    if (request.method() === 'POST' && current) {
      expect(url.pathname).toBe(rules + '/' + current.id + ':pause')
      state.pauses.push(request.postDataJSON())
      state.rule = {
        ...current,
        revision: current.revision + 1,
        enabled: false,
      }
    } else {
      expect(request.method()).toBe('PUT')
      const id = url.pathname.slice(rules.length + 1)
      if (current) expect(id).toBe(current.id)
      const body = request.postDataJSON() as Write
      state.writes.push(body)
      const { expectedRevision, ...fields } = body
      if (expectedRevision !== (current?.revision ?? 0))
        return route.fulfill({
          status: 409,
          json: { code: 'stale_revision', message: 'Server detail' },
        })
      state.rule = {
        ...fields,
        id,
        projectId: 'apollo',
        revision: expectedRevision + 1,
        updatedAt: at,
      }
    }
    await route.fulfill({ json: state.rule })
  })
  return state
}

export async function serveFailedRuns(page: Page) {
  await serveRecord(page)
  await serveAutomation(page, base)
  const rule = rules + '/' + base.id
  const reasonCode = 'automation_no_eligible_assignees'
  const run: components['schemas']['AutomationRun'] = {
    originKind: 'work_item',
    ruleId: base.id,
    ruleRevision: 6,
    sourceRecordId: recordId,
    id: 'failed',
    eventId: 'event2',
    processedAt: at,
    status: 'failed',
    reasonCode,
    steps: [{ kind: 'set_assignees', status: 'failed', reasonCode }],
  }
  await page.route(rule + '/revisions/6', (route) =>
    route.fulfill({
      json: {
        ...base,
        revision: 6,
        actions: [
          {
            kind: 'set_assignees',
            assignees: { kind: 'creator', mode: 'replace' },
          },
        ],
      },
    }),
  )
  await page.route(rule + '/runs?*', (route) => {
    const query = new URL(route.request().url()).searchParams
    if (query.get('cursor') === 'older')
      return route.fulfill({
        json: {
          items: [
            {
              ...run,
              id: 'other',
              eventId: 'event1',
              processedAt: '2026-12-21T09:00:00Z',
              status: 'skipped',
              reasonCode: 'conditions_not_met',
              steps: [],
            },
          ],
        },
      })
    return route.fulfill({ json: { items: [run], nextCursor: 'older' } })
  })
  return reasonCode
}
