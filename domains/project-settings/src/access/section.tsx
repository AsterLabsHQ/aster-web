import { useMessages } from '@aster/i18n/project-settings'
import type { SectionProps } from '../section-props'
import { TypeList } from '../type-list'
import { AccessDialog } from './dialog'
import { valuesOf } from './form'
import { audienceOf, lookOfAudience } from './kinds'

// Who sees and changes what, for each type.
export function AccessSection({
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
      label={t('access')}
      description={t('accessDetail')}
      detailOf={({ participants, limits, groups, rules }) => {
        const who =
          groups.ids.length > 0 ||
          rules.some((rule) => rule.groups.ids.length > 0)
            ? t('accessGroups')
            : t(lookOfAudience(audienceOf(participants)).name)
        return limits.length === 0
          ? who
          : t('accessLimits', { who, count: limits.length })
      }}
      renderDialog={(type, dialog) => (
        <AccessDialog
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
