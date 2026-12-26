import { useMessages } from '@aster/i18n/work-items'
import { FileSection } from '@aster/ui'
import type { WorkItem, WorkItemField } from '../types'
import type { Saves } from '../use-saves'
import { OpenedFile } from './opened-file'
import { useFieldFiles } from './use-field-files'

export function FilesField({
  field,
  item,
  saves,
}: {
  readonly field: WorkItemField
  readonly item: Pick<WorkItem, 'id' | 'values'>
  readonly saves: Saves
}) {
  const t = useMessages()
  const { name, readOnly } = field
  const { items, add, onOpen, viewer } = useFieldFiles(field, item, saves)
  return (
    <>
      <FileSection
        title={name}
        emptyText={t('formEmpty')}
        files={items}
        onOpen={onOpen}
        adding={
          readOnly === true
            ? undefined
            : {
                label: t('fileAddTo', { field: name }),
                drop: t('fileDrop'),
                onAdd: add,
              }
        }
      />
      <OpenedFile viewer={viewer} />
    </>
  )
}
