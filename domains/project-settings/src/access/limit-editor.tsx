import { useMessages } from '@aster/i18n/project-settings'
import type { Field, Role } from '../api'
import { isComputed } from '../fields/kinds'
import { WhoChoice, type Directory } from '../who-choice'
import type { Limit } from './form'

// Who sees one field, and who changes it.
export function LimitEditor({
  field,
  limit,
  directory,
  roles,
  error,
  disabled,
  onChange,
}: {
  readonly field: Field
  readonly limit: Limit
  readonly directory: Directory
  // Those that an item of the type has.
  readonly roles: readonly Pick<Role, 'id' | 'name'>[]
  readonly error: string | undefined
  readonly disabled: boolean
  readonly onChange: (limit: Limit) => void
}) {
  const t = useMessages()
  const { name } = field
  const { read, write, readGroups, writeGroups } = limit
  return (
    <>
      <WhoChoice
        directory={directory}
        label={t('accessReadGroups', { name })}
        roles={{
          label: t('accessRead', { name }),
          placeholder: t(
            readGroups.ids.length > 0 ? 'actionRolesPick' : 'accessReadAll',
          ),
          available: roles,
          value: read,
          onChange: (next) => {
            onChange({ ...limit, read: next })
          },
        }}
        groups={readGroups}
        disabled={disabled}
        error={error}
        onChange={(next) => {
          onChange({ ...limit, readGroups: next })
        }}
      />
      {/* Nobody changes what the server computes. */}
      {!isComputed(field) && (
        <WhoChoice
          directory={directory}
          label={t('accessWriteGroups', { name })}
          roles={{
            label: t('accessWrite', { name }),
            placeholder: t(
              writeGroups.ids.length > 0 ? 'actionRolesPick' : 'accessWriteAll',
            ),
            available: roles,
            value: write,
            onChange: (next) => {
              onChange({ ...limit, write: next })
            },
          }}
          groups={writeGroups}
          disabled={disabled}
          onChange={(next) => {
            onChange({ ...limit, writeGroups: next })
          }}
        />
      )}
    </>
  )
}
