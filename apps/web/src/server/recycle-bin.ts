import type { RecycleBinApi, RecycleRefusal } from '@aster/spaces'
import { HttpError } from '@aster/transport'
import { connectRecycleBin } from '@aster/transport/recycle-bin'
import { settle, type Server } from './guard'

const linkedCodes = new Set([
  'space_has_cross_project_plan_dependencies',
  'space_has_cross_project_date_rules',
  'space_has_cross_project_date_rule_bindings',
  'space_has_cross_space_relations',
  'project_has_cross_project_plan_dependencies',
  'project_has_cross_project_date_rules',
  'project_has_cross_project_date_rule_bindings',
  'project_has_cross_space_relations',
])
function recycleRefusal(error: unknown): RecycleRefusal {
  if (!(error instanceof HttpError)) return 'failed'
  if (error.status === 403) return 'forbidden'
  if (error.status === 404) return 'gone'
  if (error.status === 409) {
    if (
      error.code === 'stale_space_lifecycle_revision' ||
      error.code === 'stale_project_lifecycle_revision'
    )
      return 'stale'
    if (error.code === 'space_confirmation_mismatch') return 'nameMismatch'
    if (linkedCodes.has(error.code)) return 'linked'
  }
  return 'failed'
}

export function openRecycleBin({ token, guard }: Server): RecycleBinApi {
  const api = connectRecycleBin(token)
  const settled = settle(guard, recycleRefusal)
  // An old list never decides, so the revision is read right before.
  async function recycleSpace(spaceId: string, confirmName: string) {
    const { revision } = await guard(api.readSpaceLifecycle(spaceId))
    return api.recycleSpace(spaceId, { revision, confirmName })
  }
  async function recycleProject(projectId: string) {
    const { revision } = await guard(api.readProjectLifecycle(projectId))
    return api.deleteProject(projectId, revision)
  }
  return {
    recycleSpace: (spaceId, name) => settled(recycleSpace(spaceId, name)),
    listSpaces: (cursor, signal) =>
      guard(
        api.listSpaceRecycleBin(
          { limit: 20, ...(cursor !== undefined && { cursor }) },
          signal,
        ),
      ),
    restoreSpace: (spaceId, revision) =>
      settled(api.restoreSpaceFromRecycleBin(spaceId, { revision })),
    recycleProject: (projectId) => settled(recycleProject(projectId)),
    listProjects: (cursor, signal) =>
      guard(
        api.listProjectRecycleBin(
          { limit: 20, ...(cursor !== undefined && { cursor }) },
          signal,
        ),
      ),
    restoreProject: (projectId, revision) =>
      settled(api.restoreProjectFromRecycleBin(projectId, { revision })),
  }
}
