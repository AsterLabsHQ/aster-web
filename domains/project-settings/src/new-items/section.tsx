import { useMessages } from '@aster/i18n/project-settings'
import { newItemSlot } from '../forms/edit'
import { TypeForms } from '../forms/type-list'
import type { SectionProps } from '../section-props'
import { NewItemDialog } from './dialog'

// What people fill in for a new item, for each type.
export function NewItemsSection({ api, settings, save }: SectionProps) {
  const t = useMessages()
  return (
    <TypeForms
      settings={settings}
      slot={newItemSlot}
      label={t('newItems')}
      description={t('newItemsDetail')}
      detailOf={(form) =>
        form
          ? t('newItemAsks', { count: form.fields.length })
          : t('newItemAsksAll')
      }
      renderDialog={(type, dialog) => (
        <NewItemDialog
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
