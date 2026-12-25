import { useMessages } from '@aster/i18n/project-settings'
import { PartList } from '../part-list'
import type { SectionProps } from '../section-props'
import { TypeDialog } from './dialog'
import { dropType } from './edit'
import { kindOfType, lookOfKind } from './kinds'

// The types of work items of a project.
export function TypesSection({
  api: { newId },
  settings: { published, draft },
  save,
}: SectionProps) {
  const t = useMessages()
  const { definition } = draft
  return (
    <PartList
      label={t('types')}
      filterLabel={t('typeSearch')}
      addLabel={t('typeNew')}
      emptyTitle={t('typesNone')}
      items={definition.types}
      published={published.definition.types}
      lookOf={(type) => {
        const { icon, name } = lookOfKind(kindOfType(type))
        return {
          icon,
          kind: t(name),
          detail:
            type.disabled === true
              ? t('typeClosed')
              : t('typeFields', { count: type.fieldBindings.length }),
        }
      }}
      removal={{
        drop: dropType,
        detail: t('typeRemoveDetail'),
        refused: t('fieldStillUsed'),
      }}
      save={save}
      renderDialog={(dialog) => (
        <TypeDialog
          dialog={dialog}
          definition={definition}
          newId={newId}
          save={save}
        />
      )}
    />
  )
}
