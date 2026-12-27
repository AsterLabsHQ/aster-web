import type { Project } from './surroundings'

// An item without a visible module would be impossible to find in the project.
export function creationTypes({ role, types, modules }: Project) {
  if (role === 'viewer') return []
  return types.filter(
    ({ id, disabled }) =>
      disabled !== true &&
      modules.some((entry) => entry.typeId === id && entry.hidden !== true),
  )
}
