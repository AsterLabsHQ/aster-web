import { useMessages } from '@aster/i18n/project-settings'
import { formIn, itemPageSlot } from '../forms/edit'
import type { SectionProps } from '../section-props'
import { TypeList } from '../type-list'
import { ItemPageDialog } from './dialog'

// What the page of an item shows, for each type.
export function ItemPageSection({ api, settings, save }: SectionProps) {
  const t = useMessages()
  return (
    <TypeList
      settings={settings}
      partOf={(definition, type) => formIn(definition, type, itemPageSlot)}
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
