import { useMessages } from '@aster/i18n/project-settings'
import { PartList } from '../part-list'
import type { SectionProps } from '../section-props'
import { StepFormDialog } from './dialog'
import { dropStepForm, stepFormIcon, stepFormsOf } from './form'
import { stepsWith } from './steps'

// What people fill in when they move an item or finish a node.
export function StepFormsSection({
  api: { newId },
  settings: { published, draft },
  save,
}: SectionProps) {
  const t = useMessages()
  const { definition } = draft
  return (
    <PartList
      label={t('stepForms')}
      filterLabel={t('stepFormSearch')}
      addLabel={t('stepFormNew')}
      emptyTitle={t('stepFormsNone')}
      items={stepFormsOf(definition)}
      published={stepFormsOf(published.definition)}
      lookOf={({ id, typeId, fields }) => {
        const count = stepsWith(definition, id).length
        return {
          icon: stepFormIcon,
          kind:
            definition.types.find((type) => type.id === typeId)?.name ?? typeId,
          detail: t('stepFormDetail', {
            fields: t('newItemAsks', { count: fields.length }),
            steps:
              count === 0 ? t('stepFormUnused') : t('stepFormUses', { count }),
          }),
        }
      }}
      removal={{
        drop: dropStepForm,
        detail: t('stepFormRemoveDetail'),
        refused: t('stepFormStillUsed'),
      }}
      save={save}
      renderDialog={(dialog) => (
        <StepFormDialog
          dialog={dialog}
          definition={definition}
          newId={newId}
          save={save}
        />
      )}
    />
  )
}
