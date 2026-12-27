import { useMessages } from '@aster/i18n/automation'
import { Input } from '@aster/ui'
import type { StepProps } from '../entry'
import { PartChoice } from '../part-choice'
import { typesOf } from '../selectors'
import { titleIssue } from '../step-validation'
import { Values } from '../values'

export function CreateItem({
  value,
  context,
  disabled,
  showErrors,
  onChange,
}: StepProps) {
  const t = useMessages()
  const problem = titleIssue(value.title)
  return (
    <>
      <PartChoice
        label={t('makeType')}
        prompt={t('makeChooseType')}
        parts={typesOf(context.definition).filter(
          (type) => type.disabled !== true,
        )}
        value={value.typeId}
        disabled={disabled}
        showErrors={showErrors}
        onChange={(typeId) => {
          onChange({ ...value, typeId })
        }}
      />
      <Input
        label={t('makeTitle')}
        value={value.title ?? ''}
        error={
          problem !== undefined && (showErrors || value.title !== undefined)
            ? t(problem)
            : undefined
        }
        disabled={disabled}
        onChange={(title) => {
          onChange({ ...value, title })
        }}
      />
      <Values
        context={context}
        typeId={value.typeId}
        values={value.values}
        disabled={disabled}
        showErrors={showErrors}
        onChange={(values) => {
          onChange({ ...value, values })
        }}
      />
    </>
  )
}
