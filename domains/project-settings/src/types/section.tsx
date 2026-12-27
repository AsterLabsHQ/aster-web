import { useMessages } from '@aster/i18n/project-settings'
import { defer } from '@aster/platform'
import { Later } from '../later'
import { PartList } from '../part-list'
import type { SectionProps } from '../section-props'
import { dropType } from './edit'
import { kindOfType, lookOfKind } from './kinds'

async function loadTypeDialog() {
  return (await import('./dialog')).TypeDialog
}
const typeDialog = defer(loadTypeDialog)

// The types of work items of a project.
export function TypesSection({
  api,
  projectId,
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
        refused: t('typeStillUsed'),
      }}
      save={save}
      renderDialog={(dialog) => (
        <Later deferred={typeDialog}>
          {(TypeDialog) => (
            <TypeDialog
              dialog={dialog}
              definition={definition}
              api={api}
              projectId={projectId}
              save={save}
            />
          )}
        </Later>
      )}
    />
  )
}
