import {
  InvitationsSection,
  InviteDialog,
} from '@aster/organization/invitations'
import { useOnScreen } from '@aster/platform'
import { useState, type ComponentProps } from 'react'
import { openInvitations } from './server/invitations'
import { useFrame } from './surroundings'

type Section = { onLost: () => void }

function useInvitations(onLost: () => void) {
  const { api } = useFrame()
  const [invitations] = useState(() => openInvitations(api, onLost))
  return invitations
}

export function OrganizationInvitations({ onLost }: Section) {
  const api = useInvitations(onLost)
  return <InvitationsSection api={api} />
}

export function InvitationDialog({
  onLost,
  open,
  returnFocus,
  onClose,
  onClosed,
}: Section & Omit<ComponentProps<typeof InviteDialog>, 'api' | 'onSent'>) {
  const api = useInvitations(onLost)
  const { places } = useFrame()
  const here = useOnScreen()
  const [sent, setSent] = useState(false)
  return (
    <InviteDialog
      api={api}
      open={open}
      returnFocus={returnFocus}
      onSent={() => {
        setSent(true)
      }}
      onClose={onClose}
      onClosed={() => {
        onClosed()
        if (sent && here()) places.links.organization('invitations').onFollow()
      }}
    />
  )
}
