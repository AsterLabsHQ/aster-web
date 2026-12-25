import { useMessages } from '@aster/i18n/project-settings'
import { FormDialog, Input, RadioGroup, SearchSelect, Switch } from '@aster/ui'
import { useState } from 'react'
import type { Definition, ItemType, Refusal } from '../api'
import { choiceOf, useSelectLabels } from '../choices'
import { kindOf } from '../fields/kinds'
import { longestName, nameProblem } from '../limits'
import type { PartDialogProps } from '../part-list'
import { refusalText } from '../refusal-text'
import type { SectionProps } from '../section-props'
import { putType } from './edit'
import { typeOf, valuesOf, type TypeValues } from './form'
import { allKinds, lookOfKind } from './kinds'

// Makes a new type, or changes the one that it gets.
export function TypeDialog({
  dialog: { item: type, published, open, returnFocus, onClose, onClosed },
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
  const [values, setValues] = useState(() => valuesOf(definition, type))
  const [tried, setTried] = useState(false)
  const [focus, setFocus] = useState<object>()
  const [pending, setPending] = useState(false)
  const [refusal, setRefusal] = useState<Refusal>()
  const problem = nameProblem(values.name)
  function change(patch: Partial<TypeValues>) {
    setValues({ ...values, ...patch })
    setRefusal(undefined)
  }
  const fieldChoices = definition.fields.map(({ id, name, kind }) =>
    choiceOf(id, name, kindOf(kind).icon),
  )
  async function send() {
    setPending(true)
    setRefusal(undefined)
    const next = typeOf(values, type, newId)
    const result = await save((now) =>
      putType(now, next, new Set(values.fieldIds)),
    )
    setPending(false)
    if (typeof result === 'string') setRefusal(result)
    else onClose()
  }
  return (
    <FormDialog
      open={open}
      onOpenChange={onClose}
      onClosed={onClosed}
      returnFocus={returnFocus}
      title={type ? t('fieldEdit', { name: type.name }) : t('typeNew')}
      description={t('fieldDraftHint')}
      submitLabel={t('composerSave')}
      cancelLabel={t('stepCancel')}
      pending={pending ? t('memberSaving') : undefined}
      error={refusal && refusalText(t, refusal)}
      onSubmit={() => {
        setTried(true)
        if (problem) setFocus({})
        else void send()
      }}
    >
      <Input
        label={t('fieldName')}
        value={values.name}
        onChange={(name) => {
          change({ name })
        }}
        error={
          tried && problem
            ? problem === 'missing'
              ? t('fieldNameMissing')
              : t('textMost', { most: longestName })
            : undefined
        }
        focusRequest={focus}
      />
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
          change({ kind })
        }}
      />
      <SearchSelect
        multiple
        allowClear
        label={t('fields')}
        placeholder={t('typeFieldsNone')}
        items={fieldChoices}
        value={fieldChoices.filter(({ id }) => values.fieldIds.includes(id))}
        disabled={pending}
        labels={labels}
        onValueChange={(choices) => {
          change({ fieldIds: choices.map(({ id }) => id) })
        }}
      />
      <Switch
        label={t('typeOffered')}
        description={t('typeOfferedDetail')}
        checked={values.offered}
        disabled={pending}
        onCheckedChange={(offered) => {
          change({ offered })
        }}
      />
    </FormDialog>
  )
}
