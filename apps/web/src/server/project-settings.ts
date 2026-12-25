import { newKey } from '@aster/platform/browser'
import type {
  ProjectSettings,
  ProjectSettingsApi,
  Refusal,
} from '@aster/project-settings'
import { HttpError } from '@aster/transport'
import { connectConfiguration } from '@aster/transport/configuration'
import { connectDefinition } from '@aster/transport/definition'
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
  const content = connectConfiguration(token)
  const settled = settle(guard, refusalOf)
  return {
    newId: newKey,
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
    discard: (projectId, settings) =>
      settled(
        api
          .restoreDraft(projectId, settings.published.revision, basis(settings))
          .then(toDraft),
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
              const place = [location?.name, location?.itemName]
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
