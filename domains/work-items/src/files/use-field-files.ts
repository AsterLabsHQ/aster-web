import type { LocalFile } from '@aster/platform'
import type { FileChange, WorkItem, WorkItemField } from '../types'
import type { Saves } from '../use-saves'
import { idsOf } from '../values'
import { mostFiles } from './limits'
import { useFilesScope } from './scope'
import { useCollected } from './use-desk'
import { useSavedFiles } from './use-saved'
import { useFileViewer } from './use-viewer'

// The files of one field of an item. Each one is saved as soon as the server has it.
export function useFieldFiles(
  { id: field, required, readOnly = false }: WorkItemField,
  item: Pick<WorkItem, 'id' | 'values'>,
  saves: Saves,
) {
  const scope = useFilesScope()
  const { desk } = scope
  const viewer = useFileViewer(scope.api, scope)
  const ids = idsOf(item, field)
  const saved = useSavedFiles(ids)
  const own = [{ id: item.id, field }]
  const changed = (change: FileChange['change'], id: string) => [
    { id: item.id, patch: { files: { field, change, id } } },
  ]
  const collected = useCollected(desk, 'field/' + field, {
    most: mostFiles.field,
    taken: ids.length,
    after: async (id: string, { name, size, type }: LocalFile) => {
      const text = await saves.ask(own, changed('add', id))
      if (text !== undefined) return { text }
      saved.remember({ id, name, size, contentType: type })
      return
    },
  })
  // The last file of a field that needs one stays until there is another.
  const fixed = readOnly || (required === true && ids.length === 1)
  return {
    items: [
      ...ids.map((id) =>
        saved.toItem(
          id,
          fixed
            ? undefined
            : (id) => {
                void saves.save(own, changed('remove', id))
              },
        ),
      ),
      ...collected.items,
    ],
    add: collected.add,
    onOpen: (id: string) => {
      if (ids.includes(id)) viewer.open(saved.files, id)
    },
    viewer,
  }
}
