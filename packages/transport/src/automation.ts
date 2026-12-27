import * as z from 'zod/mini'
import { collectionPreview, preview, run, trial } from './automation-receipts'
import { rule, ruleInput, template } from './automation-rules'
import { choices } from './channel-choice'
import { conflicts, distinct } from './fields'
import { createTransport, type Cancellation, type Token } from './index'
import {
  id,
  positiveRevision,
  read,
  remove,
  send,
  type Body,
  type Registry,
} from './operations'
import { projectPath } from './record-snapshot'

const executor = z.object({
  id,
  name: z.string(),
  automationAssign: z.exactOptional(z.boolean()),
})
function unique(items: readonly { id: string }[]) {
  return distinct(items.map(({ id }) => id))
}
const executors = z.object({ items: z.array(executor).check(z.refine(unique)) })
const templates = z.object({
  configRevision: positiveRevision,
  items: z.array(template).check(z.refine(unique)),
})
const rules = z.object({ items: z.array(rule).check(z.refine(unique)) })
const page = z.object({
  items: z.array(run).check(z.refine(unique)),
  nextCursor: z.exactOptional(id),
})
const pageLimit = z.int().check(z.gte(1), z.lte(100))
const pageCursor = z.string().check(z.maxLength(512))

const pause: z.ZodMiniType<Body<'pauseAutomationRule'>> = z.strictObject({
  expectedRevision: positiveRevision,
})
const activate: z.ZodMiniType<Body<'activateProjectAutomationTemplate'>> =
  z.strictObject({
    expectedConfigRevision: positiveRevision,
    installationId: id,
  })

const catalog = projectPath + '/automation-templates'
const list = projectPath + '/automation-rules'
const one = list + '/{ruleId}'
const registry: Registry = [
  [
    'listProjectNotificationChannels',
    read(projectPath + '/notification-channels'),
  ],
  ['listAutomationRules', read(list)],
  ['getAutomationRule', read(one)],
  ['putAutomationRule', { ...send('PUT', one, ruleInput), conflicts }],
  ['deleteAutomationRule', { ...remove(one), query: ['revision'], conflicts }],
  [
    'pauseAutomationRule',
    { ...send('POST', one + ':pause', pause), conflicts },
  ],
  [
    'previewAutomationRule',
    { ...send('POST', one + ':preview', trial), conflicts },
  ],
  [
    'previewAutomationCollection',
    {
      ...read(one + '/collection-preview'),
      query: ['expectedRevision'],
      conflicts,
    },
  ],
  [
    'listAutomationRuns',
    { ...read(one + '/runs'), query: ['limit', 'cursor'] },
  ],
  ['getAutomationRuleRevision', read(one + '/revisions/{revision}')],
  [
    'listProjectAutomationExecutors',
    read(projectPath + '/automation-executors'),
  ],
  ['listProjectAutomationTemplates', read(catalog)],
  [
    'activateProjectAutomationTemplate',
    {
      ...send('POST', catalog + '/{presetId}:activate', activate),
      preconditions: ['expectedConfigRevision'],
      conflicts: { stale_config_revision: 'diff' },
    },
  ],
]

type Params = { projectId: string; ruleId: string }
type Put = Pick<
  Body<'putAutomationRule'>,
  'name' | 'installationId' | 'enabled' | 'conditionMatch' | 'expectedRevision'
> & {
  // The same runtime schema checks editor values and unchanged, read-only steps.
  trigger: object
  actions: readonly object[]
  conditions?: readonly object[]
}
function requestedRule(params: Params, value: unknown, revision?: number) {
  const item = rule.parse(value)
  if (
    item.projectId !== params.projectId ||
    item.id !== params.ruleId ||
    (revision !== undefined && item.revision !== revision)
  )
    throw new Error('AUTOMATION_RULE')
  return item
}

export function connectAutomation(token: Token) {
  const request = createTransport(registry, token)
  return {
    listProjectNotificationChannels: async (
      projectId: string,
      signal: Cancellation,
    ) => {
      const { value } = await request('listProjectNotificationChannels', {
        params: { projectId },
        signal,
      })
      return choices.parse(value).items
    },
    listAutomationRules: async (projectId: string, signal: Cancellation) => {
      const { value } = await request('listAutomationRules', {
        params: { projectId },
        signal,
      })
      const { items } = rules.parse(value)
      if (items.some((item) => item.projectId !== projectId))
        throw new Error('AUTOMATION_RULE')
      return items
    },
    getAutomationRule: async (params: Params, signal: Cancellation) => {
      const { value } = await request('getAutomationRule', { params, signal })
      return requestedRule(params, value)
    },
    putAutomationRule: async (params: Params, body: Put) => {
      const { value } = await request('putAutomationRule', { params, body })
      return requestedRule(params, value)
    },
    deleteAutomationRule: async (params: Params, revision: number) => {
      await request('deleteAutomationRule', {
        params,
        query: { revision: String(positiveRevision.parse(revision)) },
      })
      return undefined
    },
    pauseAutomationRule: async (params: Params, expectedRevision: number) => {
      const { value } = await request('pauseAutomationRule', {
        params,
        body: { expectedRevision },
      })
      return requestedRule(params, value)
    },
    previewAutomationRule: async (
      params: Params,
      body: Body<'previewAutomationRule'>,
      signal: Cancellation,
    ) => {
      const { value } = await request('previewAutomationRule', {
        params,
        body,
        signal,
      })
      const result = preview.parse(value)
      if (
        result.ruleId !== params.ruleId ||
        (body.expectedRevision !== undefined &&
          result.ruleRevision !== body.expectedRevision) ||
        (result.eventId !== undefined && result.eventId !== body.eventId) ||
        (body.eventId !== undefined && result.scheduledFor !== undefined) ||
        (body.recordId !== undefined &&
          result.sourceRecordId !== undefined &&
          result.sourceRecordId !== body.recordId) ||
        (body.nodeId !== undefined &&
          result.sourceNodeId !== undefined &&
          result.sourceNodeId !== body.nodeId) ||
        (result.actionKind === 'send_metric_digest') !==
          (body.eventId === undefined && body.recordId === undefined)
      )
        throw new Error('AUTOMATION_PREVIEW')
      return result
    },
    previewAutomationCollection: async (
      params: Params,
      expectedRevision: number,
      signal: Cancellation,
    ) => {
      const { value } = await request('previewAutomationCollection', {
        params,
        query: {
          expectedRevision: String(positiveRevision.parse(expectedRevision)),
        },
        signal,
      })
      return collectionPreview.parse(value)
    },
    listAutomationRuns: async (
      params: Params,
      cursor: string | undefined,
      signal: Cancellation,
      limit = 50,
    ) => {
      const { value } = await request('listAutomationRuns', {
        params,
        query: {
          limit: String(pageLimit.parse(limit)),
          ...(cursor !== undefined && { cursor: pageCursor.parse(cursor) }),
        },
        signal,
      })
      const result = page.parse(value)
      if (
        result.items.length > limit ||
        result.items.some((item) => item.ruleId !== params.ruleId)
      )
        throw new Error('AUTOMATION_RUNS')
      return result
    },
    getAutomationRuleRevision: async (
      params: Params,
      revision: number,
      signal: Cancellation,
    ) => {
      const { value } = await request('getAutomationRuleRevision', {
        params: {
          ...params,
          revision: String(positiveRevision.parse(revision)),
        },
        signal,
      })
      return requestedRule(params, value, revision)
    },
    listProjectAutomationExecutors: async (
      projectId: string,
      signal: Cancellation,
    ) => {
      const { value } = await request('listProjectAutomationExecutors', {
        params: { projectId },
        signal,
      })
      return executors.parse(value).items
    },
    listProjectAutomationTemplates: async (
      projectId: string,
      signal: Cancellation,
    ) => {
      const { value } = await request('listProjectAutomationTemplates', {
        params: { projectId },
        signal,
      })
      const result = templates.parse(value)
      if (
        result.items.some(
          (item) => item.rule && item.rule.projectId !== projectId,
        )
      )
        throw new Error('AUTOMATION_RULE')
      return result
    },
    activateProjectAutomationTemplate: async (
      params: { projectId: string; presetId: string },
      body: Body<'activateProjectAutomationTemplate'>,
    ) => {
      const { value } = await request('activateProjectAutomationTemplate', {
        params,
        body,
      })
      const item = rule.parse(value)
      if (
        item.projectId !== params.projectId ||
        item.installationId !== body.installationId
      )
        throw new Error('AUTOMATION_RULE')
      return item
    },
  }
}
