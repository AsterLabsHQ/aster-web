import { useMessages } from '@aster/i18n/project-settings'
import type { SectionProps } from '../section-props'
import { TypeList } from '../type-list'
import { DefaultsDialog } from './dialog'
import { defaultsOf } from './edit'

export function DefaultsSection({ settings, save }: SectionProps) {
  const t = useMessages()
  return (
    <TypeList
      settings={settings}
      partOf={(_, type) => defaultsOf(type)}
      label={t('defaults')}
      description={t('defaultsDetail')}
      detailOf={(defaults) => t('defaultCount', { count: defaults.length })}
      renderDialog={(type, dialog) => (
        <DefaultsDialog
          type={type}
          dialog={dialog}
          definition={settings.draft.definition}
          save={save}
        />
      )}
    />
  )
}
