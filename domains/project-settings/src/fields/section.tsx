import { useLocale } from '@aster/i18n'
import { useMessages } from '@aster/i18n/project-settings'
import { usersOf } from '../bindings'
import { PartList } from '../part-list'
import type { SectionProps } from '../section-props'
import { FieldDialog } from './dialog'
import { dropField } from './edit'
import { kindOf } from './kinds'

// The fields of a project. Several types can use the same one.
export function FieldsSection({
  api: { newId },
  settings: { published, draft },
  save,
}: SectionProps) {
  const t = useMessages()
  const list = new Intl.ListFormat(useLocale(), { type: 'unit' })
  const { definition } = draft
  return (
    <PartList
      label={t('fields')}
      filterLabel={t('fieldSearch')}
      addLabel={t('fieldNew')}
      emptyTitle={t('fieldsNone')}
      items={definition.fields}
      published={published.definition.fields}
      lookOf={({ id, kind }) => {
        const users = usersOf(definition, id).map(({ name }) => name)
        return {
          icon: kindOf(kind).icon,
          kind: t(kindOf(kind).name),
          detail:
            users.length === 0
              ? t('fieldUnused')
              : t('fieldUsedBy', { types: list.format(users) }),
        }
      }}
      removal={{
        drop: dropField,
        detail: t('fieldRemoveDetail'),
        refused: t('fieldStillUsed'),
      }}
      save={save}
      renderDialog={(dialog) => (
        <FieldDialog
          dialog={dialog}
          definition={definition}
          newId={newId}
          save={save}
        />
      )}
    />
  )
}
