import {
  MemberHoursSection,
  MemberHoursDialog,
} from '@aster/organization/member-hours'
import { useState, type ComponentProps } from 'react'
import { useRefreshCapacity } from './capacity'
import { openMemberHours } from './server/member-hours'
import { useFrame } from './surroundings'

type Section = { onLost: () => void }

function useHours(onLost: () => void) {
  const { api } = useFrame()
  const refresh = useRefreshCapacity()
  const [hours] = useState(() => openMemberHours(api, onLost, refresh))
  return hours
}

export function OrganizationMemberHours({ onLost }: Section) {
  const api = useHours(onLost)
  return <MemberHoursSection api={api} />
}

export function HoursDialog({
  onLost,
  member,
  open,
  returnFocus,
  onClose,
  onClosed,
}: Section & Omit<ComponentProps<typeof MemberHoursDialog>, 'api'>) {
  const api = useHours(onLost)
  return (
    <MemberHoursDialog
      api={api}
      member={member}
      open={open}
      returnFocus={returnFocus}
      onClose={onClose}
      onClosed={onClosed}
    />
  )
}
