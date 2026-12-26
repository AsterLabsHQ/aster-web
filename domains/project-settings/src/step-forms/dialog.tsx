import { useMessages } from '@aster/i18n/project-settings'
import { Select } from '@aster/ui'
import { useState } from 'react'
import type { Definition, Edit, Form } from '../api'
import { askable, brokenConditions } from '../forms/asked'
import { AskedFields } from '../forms/asked-fields'
import { PartChoice } from '../part-choice'
import { PartDialog } from '../part-dialog'
import type { PartDialogProps } from '../part-list'
import type { SectionProps } from '../section-props'
import { useStepName } from './name'
import { formOf, putStepForm, valuesOf } from './form'
import { freeSteps } from './steps'

// Makes a form for steps of a workflow, or changes the one that it gets.
export function StepFormDialog({
  dialog,
  definition,
  newId,
  save,
}: {
  readonly dialog: PartDialogProps<Form>
  readonly definition: Definition
  readonly newId: () => string
} & Pick<SectionProps, 'save'>) {
  const t = useMessages()
  const stepName = useStepName()
  const { item: form } = dialog
  const [values, setValues] = useState(() => valuesOf(definition, form))
  const { typeId, asked, stepIds } = values
  const { types } = definition
  const type = types.find(({ id }) => id === typeId)
  const fields = type ? askable(definition, type) : []
  const [broken] = type ? brokenConditions(fields, type, asked) : []
  const steps = type ? freeSteps(definition, typeId, form?.id) : []
  function commit(): Edit {
    const next = formOf(values, form, newId)
    return (now) => putStepForm(now, next, new Set(stepIds))
  }
  return (
    <PartDialog
      dialog={dialog}
      addTitle={t('stepFormNew')}
      values={values}
      onChange={setValues}
      invalid={!type || asked.length === 0}
      problem={
        broken &&
        t('conditionBroken', {
          name: fields.find(({ id }) => id === broken.id)?.name ?? broken.id,
        })
      }
      commit={commit}
      save={save}
    >
      {({ tried, pending }) => (
        <>
          <Select
            label={t('stepFormType')}
            placeholder={t('relationTypeNone')}
            options={types
              .filter(({ id, disabled }) => disabled !== true || id === typeId)
              .map(({ id, name }) => ({ value: id, label: name }))}
            value={typeId}
            // Its fields and steps are those of the type.
            disabled={pending || form !== undefined}
            error={tried && !type ? t('relationTypeMissing') : undefined}
            onValueChange={(next) => {
              if (next !== typeId)
                setValues({ ...values, typeId: next, asked: [], stepIds: [] })
            }}
          />
          {type && (
            <>
              <AskedFields
                type={type}
                fields={fields}
                asked={asked}
                disabled={pending}
                error={
                  tried && asked.length === 0 ? t('stepFormEmpty') : undefined
                }
                onChange={(next) => {
                  setValues({ ...values, asked: next })
                }}
              />
              <PartChoice
                label={t('stepFormSteps')}
                placeholder={t(
                  steps.length === 0 ? 'stepFormNoSteps' : 'stepFormUnused',
                )}
                parts={steps.map((step) => ({
                  id: step.id,
                  name: stepName(step),
                }))}
                value={stepIds}
                disabled={pending || steps.length === 0}
                onChange={(next) => {
                  setValues({ ...values, stepIds: next })
                }}
              />
            </>
          )}
        </>
      )}
    </PartDialog>
  )
}
