import { useMessages } from '@aster/i18n/project-settings'
import type { Field, Role } from '../api'
import { isComputed } from '../forms/asked'
import { PartChoice } from '../part-choice'
import { goneRoles, type Limit } from './form'

// Who sees one field, and who changes it.
export function LimitEditor({
  field,
  limit,
  roles,
  error,
  disabled,
  onChange,
}: {
  readonly field: Field
  readonly limit: Limit
  // Those that an item of the type has.
  readonly roles: readonly Pick<Role, 'id' | 'name'>[]
  readonly error: string | undefined
  readonly disabled: boolean
  readonly onChange: (limit: Limit) => void
}) {
  const t = useMessages()
  const { name } = field
  const { read, write, readGroups, writeGroups } = limit
  const parts = [
    ...roles,
    ...goneRoles(limit, roles).map((id) => ({ id, name: t('accessRoleGone') })),
  ]
  return (
    <>
      <PartChoice
        label={t('accessRead', { name })}
        placeholder={t(readGroups ? 'accessGroups' : 'accessReadAll')}
        parts={parts}
        value={read}
        disabled={disabled}
        error={error}
        onChange={(next) => {
          onChange({ ...limit, read: next })
        }}
      />
      {/* Nobody changes what the server computes. */}
      {!isComputed(field) && (
        <PartChoice
          label={t('accessWrite', { name })}
          placeholder={t(writeGroups ? 'accessGroups' : 'accessWriteAll')}
          parts={parts}
          value={write}
          disabled={disabled}
          onChange={(next) => {
            onChange({ ...limit, write: next })
          }}
        />
      )}
    </>
  )
}
