import type { Answer } from '@aster/platform'
import type { Message, useMessages } from '@aster/i18n/spaces'
import type { Choice } from '@aster/ui'
import type { SpaceAuditEntry } from '../data/audit'
import type { Member, SpaceRole } from '../data/members'

// Ordered by group: settings & permissions, projects & templates, views & charts.
export const auditEventTypes = [
  'space.settings_updated',
  'space.membership_updated',
  'space.access_policy_updated',
  'space.system_department_grants_updated',
  'space.user_group_created',
  'space.user_group_updated',
  'space.access_request_submitted',
  'space.access_request_decided',
  'space.access_request_superseded',
  'space.deleted',
  'space.restored',
  'space.project_deleted',
  'space.project_restored',
  'space.project_template_draft_derived',
  'space.project_template_published',
  'space.project_template_components_imported',
  'space.project_template_deleted',
  'space.project_template_restored',
  'space.panorama_view_created',
  'space.panorama_view_updated',
  'space.panorama_view_deleted',
  'space.panorama_view_restored',
  'space.metric_board_created',
  'space.metric_board_updated',
  'space.metric_board_access_updated',
  'space.metric_board_deleted',
  'space.metric_board_restored',
  'space.metric_chart_created',
  'space.metric_chart_updated',
  'space.metric_chart_deleted',
  'space.metric_chart_restored',
] as const

export function eventMessage(type: string): Message {
  switch (type) {
    case 'space.settings_updated':
      return 'spaceAuditSettingsUpdated'
    case 'space.membership_updated':
      return 'spaceAuditMembershipUpdated'
    case 'space.access_policy_updated':
      return 'spaceAuditAccessPolicyUpdated'
    case 'space.system_department_grants_updated':
      return 'spaceAuditDepartmentGrantsUpdated'
    case 'space.user_group_created':
      return 'spaceAuditUserGroupCreated'
    case 'space.user_group_updated':
      return 'spaceAuditUserGroupUpdated'
    case 'space.access_request_submitted':
      return 'spaceAuditAccessRequestSubmitted'
    case 'space.access_request_decided':
      return 'spaceAuditAccessRequestDecided'
    case 'space.access_request_superseded':
      return 'spaceAuditAccessRequestSuperseded'
    case 'space.deleted':
      return 'spaceAuditSpaceDeleted'
    case 'space.restored':
      return 'spaceAuditSpaceRestored'
    case 'space.project_deleted':
      return 'spaceAuditProjectDeleted'
    case 'space.project_restored':
      return 'spaceAuditProjectRestored'
    case 'space.project_template_draft_derived':
      return 'spaceAuditTemplateDraftDerived'
    case 'space.project_template_published':
      return 'spaceAuditTemplatePublished'
    case 'space.project_template_components_imported':
      return 'spaceAuditTemplateComponentsImported'
    case 'space.project_template_deleted':
      return 'spaceAuditTemplateDeleted'
    case 'space.project_template_restored':
      return 'spaceAuditTemplateRestored'
    case 'space.panorama_view_created':
      return 'spaceAuditPanoramaViewCreated'
    case 'space.panorama_view_updated':
      return 'spaceAuditPanoramaViewUpdated'
    case 'space.panorama_view_deleted':
      return 'spaceAuditPanoramaViewDeleted'
    case 'space.panorama_view_restored':
      return 'spaceAuditPanoramaViewRestored'
    case 'space.metric_board_created':
      return 'spaceAuditMetricBoardCreated'
    case 'space.metric_board_updated':
      return 'spaceAuditMetricBoardUpdated'
    case 'space.metric_board_access_updated':
      return 'spaceAuditMetricBoardAccessUpdated'
    case 'space.metric_board_deleted':
      return 'spaceAuditMetricBoardDeleted'
    case 'space.metric_board_restored':
      return 'spaceAuditMetricBoardRestored'
    case 'space.metric_chart_created':
      return 'spaceAuditMetricChartCreated'
    case 'space.metric_chart_updated':
      return 'spaceAuditMetricChartUpdated'
    case 'space.metric_chart_deleted':
      return 'spaceAuditMetricChartDeleted'
    case 'space.metric_chart_restored':
      return 'spaceAuditMetricChartRestored'
    default:
      return 'spaceAuditOther'
  }
}

export function eventHasDetails(type: string): boolean {
  switch (type) {
    case 'space.settings_updated':
    case 'space.membership_updated':
    case 'space.access_policy_updated':
    case 'space.user_group_created':
    case 'space.user_group_updated':
    case 'space.access_request_decided':
      return true
    default:
      return false
  }
}

export function namesOf(
  known: readonly { readonly id: string; readonly name: string }[],
): ReadonlyMap<string, string> {
  return new Map(known.map(({ id, name }) => [id, name]))
}

// Whom or what an entry is about, where this space knows the name.
export function subjectOf(
  { resource }: SpaceAuditEntry,
  members: ReadonlyMap<string, string>,
  projects: ReadonlyMap<string, string>,
): string | undefined {
  if (!resource) return undefined
  switch (resource.type) {
    case 'space_member':
      return members.get(resource.id)
    case 'project_lifecycle':
      return projects.get(resource.id)
    default:
      return undefined
  }
}

type Translate = ReturnType<typeof useMessages>

export function eventChoices(t: Translate): readonly Choice[] {
  return auditEventTypes.map((id) => ({
    kind: 'option' as const,
    id,
    label: t(eventMessage(id)),
  }))
}

export function actorChoices(
  members: readonly Member<SpaceRole>[],
): readonly Choice[] {
  return members.map(({ id, name }) => ({
    kind: 'person' as const,
    id,
    label: name,
  }))
}

// What the search for a member says while the members are not there. Then it looks by itself.
export function waitingSearch(
  state: Answer<unknown>['state'],
  query: string,
  onQueryChange: (query: string) => void,
) {
  if (state === 'ready') return undefined
  return {
    query,
    onQueryChange,
    phase: state === 'failed' ? ('failed' as const) : ('searching' as const),
  }
}
