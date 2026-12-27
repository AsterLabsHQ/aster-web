import { useMessages } from '@aster/i18n/project-settings'
import { PartList } from '../part-list'
import type { SectionProps } from '../section-props'
import { sprintOf } from '../types/sprint'
import { RelationDialog } from './dialog'
import { dropRelation, relationIcon } from './form'

// How items belong together. The tab "Links" of an item offers these.
export function RelationsSection({
  api: { newId },
  settings: { published, draft },
  save,
}: SectionProps) {
  const t = useMessages()
  const { definition } = draft
  const nameOf = (typeId: string) =>
    definition.types.find(({ id }) => id === typeId)?.name ?? typeId
  return (
    <PartList
      label={t('relations')}
      filterLabel={t('relationSearch')}
      addLabel={t('relationNew')}
      emptyTitle={t('relationsNone')}
      items={definition.relations}
      published={published.definition.relations}
      lookOf={({ hierarchy, reverseName, sourceTypeId, targetTypeId }) => ({
        icon: relationIcon,
        kind: t(hierarchy === true ? 'relationTree' : 'relationPlain'),
        detail: t('relationEnds', {
          from: nameOf(sourceTypeId),
          to: nameOf(targetTypeId),
          reverse: reverseName,
        }),
      })}
      removal={{
        drop: dropRelation,
        detail: t('relationRemoveDetail'),
        refused: t('relationStillUsed'),
        keeps: (id) => {
          const type = sprintOf(definition, id)
          return type && t('relationSprint', { type: type.name })
        },
      }}
      save={save}
      renderDialog={(dialog) => (
        <RelationDialog
          dialog={dialog}
          definition={definition}
          newId={newId}
          save={save}
        />
      )}
    />
  )
}
