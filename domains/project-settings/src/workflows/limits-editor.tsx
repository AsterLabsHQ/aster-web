import { useMessages } from '@aster/i18n/project-settings'
import type { Definition, Move } from '../api'
import { PartChoice } from '../part-choice'
import { fittingRoles } from '../roles/fitting'
import { movesOf, type WorkflowValues } from './form'
import { isLimited, keyOfMove, letRoles, limit } from './moves'
import { useStatusName } from './statuses'

type LimitsProps = {
  readonly definition: Definition
  readonly values: WorkflowValues
  readonly tried: boolean
  readonly disabled: boolean
  readonly onChange: (values: WorkflowValues) => void
}

// The names of the two statuses.
type Ends = { readonly from: string; readonly to: string }

function Limit({
  move,
  ends,
  definition,
  values,
  tried,
  disabled,
  onChange,
}: { readonly move: Move; readonly ends: Ends } & LimitsProps) {
  const t = useMessages()
  const { roleIds = [] } = move
  const types = definition.types.filter(({ id }) => values.typeIds.includes(id))
  const roles = fittingRoles(definition, types, roleIds)
  return (
    <PartChoice
      label={t('limitWho', ends)}
      placeholder={t(roles.length === 0 ? 'flowRolesNone' : 'flowRolesPick')}
      parts={roles}
      value={roleIds}
      disabled={disabled}
      error={tried && roleIds.length === 0 ? t('limitWhoMissing') : undefined}
      onChange={(next) => {
        onChange({
          ...values,
          moves: letRoles(movesOf(values), keyOfMove(move), next),
        })
      }}
    />
  )
}

// Which moves only some people may make. Most workflows need none.
export function LimitsEditor(props: LimitsProps) {
  const { definition, values, tried, disabled, onChange } = props
  const t = useMessages()
  const nameOf = useStatusName()
  const moves = movesOf(values)
  function statusName(id: string) {
    const index = values.statuses.findIndex((status) => status.id === id)
    const status = values.statuses.at(index)
    return status ? nameOf(status, index + 1) : id
  }
  const endsOf = ({ from, to }: Move): Ends => ({
    from: statusName(from),
    to: statusName(to),
  })
  const limited = moves.filter(isLimited)
  return (
    <>
      <PartChoice
        label={t('limits')}
        placeholder={t('limitsNone')}
        parts={moves.map((move) => ({
          id: keyOfMove(move),
          name: t('moveName', endsOf(move)),
        }))}
        value={limited.map(keyOfMove)}
        disabled={disabled}
        onChange={(keys) => {
          onChange({ ...values, moves: limit(moves, keys) })
        }}
      />
      {limited.map((move) => (
        <Limit
          key={keyOfMove(move)}
          move={move}
          ends={endsOf(move)}
          definition={definition}
          values={values}
          tried={tried}
          disabled={disabled}
          onChange={onChange}
        />
      ))}
    </>
  )
}
