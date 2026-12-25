import { useLocale } from '@aster/i18n'
import { useMessages } from '@aster/i18n/project-settings'
import { PartList } from '../part-list'
import type { SectionProps } from '../section-props'
import { RoleDialog } from './dialog'
import { dropRole, typesWith } from './edit'
import { roleIcon } from './form'

// Who people are for an item. Several types can use the same role.
export function RolesSection({
  api: { newId },
  settings: { published, draft },
  save,
}: SectionProps) {
  const t = useMessages()
  const list = new Intl.ListFormat(useLocale(), { type: 'unit' })
  const { definition } = draft
  return (
    <PartList
      label={t('roles')}
      filterLabel={t('roleSearch')}
      addLabel={t('roleNew')}
      emptyTitle={t('rolesNone')}
      items={definition.roles}
      published={published.definition.roles}
      lookOf={({ id, multiple }) => {
        const users = typesWith(definition, id).map(({ name }) => name)
        return {
          icon: roleIcon,
          kind: t(multiple === true ? 'roleMany' : 'roleOne'),
          detail:
            users.length === 0
              ? t('fieldUnused')
              : t('fieldUsedBy', { types: list.format(users) }),
        }
      }}
      removal={{
        drop: dropRole,
        detail: t('roleRemoveDetail'),
        refused: t('fieldStillUsed'),
      }}
      save={save}
      renderDialog={(dialog) => (
        <RoleDialog
          dialog={dialog}
          definition={definition}
          newId={newId}
          save={save}
        />
      )}
    />
  )
}
