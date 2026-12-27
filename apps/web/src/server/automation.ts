import type { AutomationApi, AutomationRefusal } from '@aster/project-settings'
import { HttpError } from '@aster/transport'
import { connectAutomation } from '@aster/transport/automation'
import { connectPeople } from '@aster/transport/people'
import { connectRecords } from '@aster/transport/records'
import { connectSearch } from '@aster/transport/search'
import { settle, type Server } from './guard'

function refusal(error: unknown): AutomationRefusal {
  if (!(error instanceof HttpError))
    return error instanceof Error && error.message === 'TRANSPORT_BODY'
      ? 'invalid'
      : 'failed'
  switch (error.code) {
    case 'stale_revision':
      return 'stale'
    case 'stale_config_revision':
      return 'staleTemplate'
    case 'automation_template_already_activated':
      return 'activated'
    case 'automation_rule_deleted':
    case 'automation_rule_not_found':
    case 'automation_template_not_found':
      return 'gone'
    case 'automation_event_not_found':
      return 'noEvent'
    case 'automation_authority_unavailable':
      return 'authority'
    case 'automation_no_eligible_assignees':
      return 'noAssignees'
    case 'automation_assignment_forbidden':
      return 'noAssignmentRight'
    case 'invalid_assignee':
      return 'invalidAssignee'
    case 'automation_notification_channel_unavailable':
      return 'channelGone'
    case 'metric_digest_recipient_unavailable':
      return 'recipientLost'
    case 'record_not_found':
      return 'missingItem'
    case 'invalid_automation_preview_selector':
      return 'trialSelector'
    case 'invalid_schedule_range':
      return 'invalidDates'
  }
  if (error.status === 403) return 'forbidden'
  if (error.status === 404) return 'gone'
  return error.status === 400 || error.status === 409 ? 'invalid' : 'failed'
}

export function openAutomation(
  { token, guard }: Server,
  projectId: string,
): AutomationApi {
  const api = connectAutomation(token)
  const people = connectPeople(token)
  const records = connectRecords(token)
  const search = connectSearch(token)
  const settled = settle(guard, refusal)
  const params = (ruleId: string) => ({ projectId, ruleId })
  return {
    list: async (signal) => {
      try {
        const [rules, executors, channels, { items, configRevision }] =
          await guard(
            Promise.all([
              api.listAutomationRules(projectId, signal),
              api.listProjectAutomationExecutors(projectId, signal),
              api.listProjectNotificationChannels(projectId, signal),
              api.listProjectAutomationTemplates(projectId, signal),
            ]),
          )
        const templates = items.map(
          ({ id, name, trigger, rule, action, actions }) => {
            // Templates have exactly one of the two representations.
            const steps = action ? [action] : actions
            if (!steps) throw new Error('AUTOMATION_TEMPLATE')
            return { id, name, trigger, actions: steps, ...(rule && { rule }) }
          },
        )
        return { rules, executors, channels, templates, configRevision }
      } catch (error) {
        if (
          error instanceof HttpError &&
          (error.status === 403 || error.status === 404)
        )
          return null
        throw error
      }
    },
    get: (id, signal) => settled(api.getAutomationRule(params(id), signal)),
    revision: (id, revision, signal) =>
      guard(api.getAutomationRuleRevision(params(id), revision, signal)),
    put: (id, input) => settled(api.putAutomationRule(params(id), input)),
    pause: ({ id, revision }) =>
      settled(api.pauseAutomationRule(params(id), revision)),
    remove: ({ id, revision }) =>
      settled(api.deleteAutomationRule(params(id), revision)),
    activate: (presetId, installationId, expectedConfigRevision) =>
      settled(
        api.activateProjectAutomationTemplate(
          { projectId, presetId },
          { installationId, expectedConfigRevision },
        ),
      ),
    runs: (id, cursor, signal, limit) =>
      guard(api.listAutomationRuns(params(id), cursor, signal, limit)),
    members: async (signal) => {
      const members = await guard(people.listMembers(projectId, signal))
      return members.map(({ id, name, disabled, kind }) => {
        if (kind !== 'human' && kind !== 'agent')
          throw new Error('AUTOMATION_MEMBER')
        return { id, name, disabled, kind }
      })
    },
    search: async (query, typeId, signal) => {
      const groups = await guard(
        search.search(
          {
            categories: ['work_items'],
            projectIds: [projectId],
            typeIds: [typeId],
            query,
            includeCompleted: true,
            limit: 20,
          },
          signal,
        ),
      )
      return groups.flatMap(({ items }) =>
        items.filter(
          (hit) => hit.kind === 'work_item' && hit.projectId === projectId,
        ),
      )
    },
    events: (recordId, cursor, signal) =>
      guard(records.listHistory({ projectId, recordId }, cursor, signal)),
    preview: ({ id, revision }, target, signal) =>
      target === 'automation.collection_scheduled'
        ? settled(api.previewAutomationCollection(params(id), revision, signal))
        : settled(
            api.previewAutomationRule(
              params(id),
              {
                ...(target !== 'automation.recurring_scheduled' && target),
                expectedRevision: revision,
              },
              signal,
            ),
          ),
  }
}
