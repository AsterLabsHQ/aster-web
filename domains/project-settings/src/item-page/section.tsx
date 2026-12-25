import { useMessages } from '@aster/i18n/project-settings'
import { itemPageSlot } from '../forms/edit'
import { TypeForms } from '../forms/type-list'
import type { SectionProps } from '../section-props'
import { ItemPageDialog } from './dialog'

// What the page of an item shows, for each type.
export function ItemPageSection({ api, settings, save }: SectionProps) {
  const t = useMessages()
  return (
    <TypeForms
      settings={settings}
      slot={itemPageSlot}
      label={t('itemPage')}
      description={t('itemPageDetail')}
      detailOf={(form) =>
        form
          ? t('itemPageShows', { count: form.fields.length })
          : t('newItemAsksAll')
      }
      renderDialog={(type, dialog) => (
        <ItemPageDialog
          type={type}
          dialog={dialog}
          definition={settings.draft.definition}
          newId={api.newId}
          save={save}
        />
      )}
    />
  )
}
