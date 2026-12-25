import { useMessages } from '@aster/i18n/project-settings'
import { RadioGroup, SearchSelect, Switch } from '@aster/ui'
import { useState } from 'react'
import type { Definition, Edit, ItemType } from '../api'
import { choiceOf, useSelectLabels } from '../choices'
import { kindOf } from '../fields/kinds'
import { PartDialog } from '../part-dialog'
import type { PartDialogProps } from '../part-list'
import type { SectionProps } from '../section-props'
import { putType } from './edit'
import { typeOf, valuesOf } from './form'
import { allKinds, lookOfKind } from './kinds'

// Makes a new type, or changes the one that it gets.
export function TypeDialog({
  dialog,
  definition,
  newId,
  save,
}: {
  readonly dialog: PartDialogProps<ItemType>
  readonly definition: Definition
  readonly newId: () => string
} & Pick<SectionProps, 'save'>) {
  const t = useMessages()
  const labels = useSelectLabels()
  const { item: type, published } = dialog
  const [values, setValues] = useState(() => valuesOf(definition, type))
  const fieldChoices = definition.fields.map(({ id, name, kind }) =>
    choiceOf(id, name, kindOf(kind).icon),
  )
  function commit(): Edit {
    const next = typeOf(values, type, newId)
    return (now) => putType(now, next, new Set(values.fieldIds))
  }
  return (
    <PartDialog
      dialog={dialog}
      addTitle={t('typeNew')}
      values={values}
      onChange={setValues}
      commit={commit}
      save={save}
    >
      {({ pending }) => (
        <>
          <RadioGroup
            label={t('typePlace')}
            value={values.kind}
            // Its items stand below others or not, so this stays.
            disabled={pending || published}
            options={allKinds.map((kind) => ({
              value: kind,
              label: t(lookOfKind(kind).name),
              description: t(lookOfKind(kind).detail),
            }))}
            onValueChange={(kind) => {
              setValues({ ...values, kind })
            }}
          />
          <SearchSelect
            multiple
            allowClear
            label={t('fields')}
            placeholder={t('typeFieldsNone')}
            items={fieldChoices}
            value={fieldChoices.filter(({ id }) =>
              values.fieldIds.includes(id),
            )}
            disabled={pending}
            labels={labels}
            onValueChange={(choices) => {
              setValues({ ...values, fieldIds: choices.map(({ id }) => id) })
            }}
          />
          <Switch
            label={t('typeOffered')}
            description={t('typeOfferedDetail')}
            checked={values.offered}
            disabled={pending}
            onCheckedChange={(offered) => {
              setValues({ ...values, offered })
            }}
          />
        </>
      )}
    </PartDialog>
  )
}
