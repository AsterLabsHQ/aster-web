import { useMessages } from '@aster/i18n/project-settings'
import { Switch } from '@aster/ui'
import { useState } from 'react'
import type { Definition, Edit, Role } from '../api'
import { PartDialog } from '../part-dialog'
import type { PartDialogProps } from '../part-list'
import type { SectionProps } from '../section-props'
import { TypeChoice } from '../type-choice'
import { putRole } from './edit'
import { roleOf, valuesOf } from './form'

// Makes a new role, or changes the one that it gets.
export function RoleDialog({
  dialog,
  definition,
  newId,
  save,
}: {
  readonly dialog: PartDialogProps<Role>
  readonly definition: Definition
  readonly newId: () => string
} & Pick<SectionProps, 'save'>) {
  const t = useMessages()
  const { item: role } = dialog
  const [values, setValues] = useState(() => valuesOf(definition, role))
  function commit(): Edit {
    const next = roleOf(values, role, newId)
    return (now) => putRole(now, next, new Set(values.typeIds))
  }
  return (
    <PartDialog
      dialog={dialog}
      addTitle={t('roleNew')}
      values={values}
      onChange={setValues}
      commit={commit}
      save={save}
    >
      {({ pending }) => (
        <>
          <TypeChoice
            types={definition.types}
            value={values.typeIds}
            disabled={pending}
            onChange={(typeIds) => {
              setValues({ ...values, typeIds })
            }}
          />
          <Switch
            label={t('roleSeveral')}
            description={t('roleSeveralDetail')}
            checked={values.multiple}
            disabled={pending}
            onCheckedChange={(multiple) => {
              setValues({ ...values, multiple })
            }}
          />
        </>
      )}
    </PartDialog>
  )
}
