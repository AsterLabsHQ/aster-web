import { newKey } from '@aster/platform/browser'
import type {
  ProjectSettings,
  ProjectSettingsApi,
  Refusal,
} from '@aster/project-settings'
import { HttpError } from '@aster/transport'
import { connectConfiguration } from '@aster/transport/configuration'
import { connectDefinition } from '@aster/transport/definition'
import { connectProjectGroups } from '@aster/transport/groups'
import { connectSettings } from '@aster/transport/settings'
import { settle, type Server } from './guard'

function refusalOf(error: unknown): Refusal {
  if (!(error instanceof HttpError))
    // The contract does not allow it, so it was not even sent.
    return error instanceof Error && error.message === 'TRANSPORT_BODY'
      ? 'refused'
      : 'failed'
  if (error.recovery === 'diff') return 'stale'
  if (error.recovery === 'repreview') return 'repreview'
  switch (error.status) {
    case 400:
      if (error.code === 'invalid_field') return 'invalidField'
      if (error.code === 'invalid_field_option') return 'invalidOption'
      if (error.code === 'invalid_workflow_status') return 'invalidStatus'
      if (error.code === 'invalid_project_workflow_node') return 'invalidNode'
      if (error.code === 'invalid_workflow_selection_rule')
        return 'invalidWorkflowRule'
      if (error.code === 'invalid_workflow_selection_condition')
        return 'invalidWorkflowCondition'
      if (error.code === 'invalid_permission_group_references')
        return 'invalidGroups'
      return error.code === 'invalid_project_field_default'
        ? 'invalidDefault'
        : 'refused'
    case 409:
      return 'refused'
    case 403:
      return 'forbidden'
    case 404:
      return 'gone'
    default:
      return 'failed'
  }
}

const versionsPerPage = 20

type DraftAnswer = Awaited<
  ReturnType<ReturnType<typeof connectDefinition>['readDraft']>
>
const toDraft = (draft: DraftAnswer) => ({
  revision: draft.revision,
  projectRevision: draft.baseProjectRevision,
  definition: draft.configuration,
})
const toNavigation = ({
  revision,
  modules,
}: Awaited<
  ReturnType<ReturnType<typeof connectConfiguration>['readModules']>
>) => ({ revision, entries: modules })
// What a request builds on.
const basis = ({ draft, projectRevision }: ProjectSettings) => ({
  revision: draft.revision,
  baseProjectRevision: projectRevision,
})

export function openProjectSettings({
  token,
  guard,
}: Server): ProjectSettingsApi {
  const api = connectDefinition(token)
  const groups = connectProjectGroups(token)
  const settingsApi = connectSettings(token)
  const content = connectConfiguration(token)
  const settled = settle(guard, refusalOf)
  // Discard names immediately if a directory is no longer accessible.
  async function directory<Value>(request: Promise<Value>) {
    try {
      return await guard(request)
    } catch (error) {
      if (
        error instanceof HttpError &&
        (error.status === 403 || error.status === 404)
      )
        return null
      throw error
    }
  }
  return {
    newId: newKey,
    listBusinessLines: (projectId, signal) =>
      directory(
        api.readBusinessLines(projectId, signal).then(({ items }) => items),
      ),
    listGroups: (projectId, signal) =>
      directory(groups.listProjectPermissionGroups(projectId, signal)),
    readBasics: (projectId, signal) =>
      guard(settingsApi.readProjectSettings(projectId, signal)),
    saveBasics: (projectId, change) =>
      settled(settingsApi.changeProjectSettings(projectId, change)),
    read: (projectId, signal) =>
      guard(
        Promise.all([
          api.readProjectRevision(projectId, signal),
          api.readDraft(projectId, signal),
          api.readCurrentRelease(projectId, signal),
        ]).then(([projectRevision, draft, release]) => ({
          projectRevision,
          published: {
            revision: release.revision,
            definition: release.configuration,
          },
          draft: toDraft(draft),
        })),
      ),
    readNavigation: (projectId, signal) =>
      guard(content.readModules(projectId, signal).then(toNavigation)),
    saveNavigation: (projectId, { revision, entries }) =>
      settled(
        content
          .saveModules(projectId, { revision, modules: [...entries] })
          .then(toNavigation),
      ),
    save: (projectId, settings, configuration) =>
      settled(
        api
          .saveDraft(projectId, { ...basis(settings), configuration })
          .then(toDraft),
      ),
    restore: (projectId, settings, version) =>
      settled(
        api.restoreDraft(projectId, version, basis(settings)).then(toDraft),
      ),
    listVersions: (projectId, cursor, signal) =>
      guard(
        api
          .listReleases(
            projectId,
            versionsPerPage,
            cursor === undefined ? undefined : Number(cursor),
            signal,
          )
          .then(({ items, nextBeforeRevision }) => ({
            items: items.map((one) => ({
              revision: one.revision,
              publishedAt: one.publishedAt,
              current: one.isCurrent,
              movesItems: one.workflowUpgradeState !== undefined,
              ...(one.restoredFromRevision !== undefined && {
                restoredFrom: one.restoredFromRevision,
              }),
            })),
            ...(nextBeforeRevision !== undefined && {
              nextCursor: String(nextBeforeRevision),
            }),
          })),
      ),
    readVersion: (projectId, { revision, movesItems }, signal) =>
      guard(
        Promise.all([
          // The list may end before the version that came before this one.
          api
            .listReleases(projectId, 1, revision, signal)
            .then(({ items: [before] }) =>
              before
                ? api.compareReleases(
                    projectId,
                    { fromRevision: before.revision, toRevision: revision },
                    signal,
                  )
                : undefined,
            ),
          movesItems
            ? api.readWorkflowUpgrade(projectId, revision, signal)
            : undefined,
        ]).then(([changes, upgrade]) => ({
          ...(changes && { changes }),
          ...(upgrade && {
            upgrade: {
              state: upgrade.state,
              moved: upgrade.upgraded,
              staying: upgrade.needsConfirmation,
            },
          }),
        })),
      ),
    preview: (projectId, settings, autoUpgradeUnfinished) =>
      settled(
        api
          .previewDraft(projectId, {
            ...basis(settings),
            autoUpgradeUnfinished,
          })
          .then((preview) => ({
            changes: preview.changes,
            affectedTypes: preview.affectedTypes.map((type) => ({
              typeId: type.typeId,
              count: type.activeRecordCount + type.archivedRecordCount,
            })),
            issues: preview.issues.map(({ code, location }) => {
              const place = [
                location?.name,
                location?.itemName,
                location?.workItemTypeName,
              ]
                .filter(Boolean)
                .join(' · ')
              return { code, ...(place !== '' && { place }) }
            }),
            ...(preview.workflowUpgrade && {
              upgrade: {
                moving: preview.workflowUpgrade.eligible,
                staying: preview.workflowUpgrade.needsConfirmation,
              },
            }),
            ...(preview.previewHash !== undefined && {
              hash: preview.previewHash,
            }),
          })),
      ),
    publish: (projectId, settings, { hash, upgrade }) =>
      settled(
        api
          .publishDraft(projectId, {
            ...basis(settings),
            previewHash: hash,
            autoUpgradeUnfinished: upgrade,
          })
          .then(() => undefined),
      ),
  }
}
