import { useMessages } from '@aster/i18n/project-settings'
import type { SectionProps } from '../section-props'
import { TypeList } from '../type-list'
import { ActionsDialog } from './dialog'
import { ruledCount, valuesOf } from './form'

// Who may do what with the items of each type.
export function ActionsSection({
  api,
  projectId,
  settings,
  save,
}: SectionProps) {
  const t = useMessages()
  return (
    <TypeList
      settings={settings}
      partOf={(_definition, type) => valuesOf(type)}
      label={t('actions')}
      description={t('actionsDetail')}
      detailOf={(values) => {
        const count = ruledCount(values)
        return count === 0 ? t('actionUsual') : t('actionRules', { count })
      }}
      renderDialog={(type, dialog) => (
        <ActionsDialog
          api={api}
          projectId={projectId}
          type={type}
          dialog={dialog}
          definition={settings.draft.definition}
          save={save}
        />
      )}
    />
  )
}
