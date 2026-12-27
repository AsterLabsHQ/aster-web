import { DirectoryPage } from '@aster/identity/directory'
import { useMessages } from '@aster/i18n/web'
import { FormSkeleton, useOpening } from '@aster/ui'
import { Suspense, useState } from 'react'
import { useHandoverDialog } from './handover'
import { HoursDialog, InvitationDialog } from './organization-sections'
import { openDirectory } from './server/directory'
import { useFrame } from './surroundings'

// Organization members, for organization administrators.
export function DirectoryRoute() {
  const { places, api, me, tenantAdmin } = useFrame()
  const handover = useHandoverDialog()
  const t = useMessages()
  const [lost, setLost] = useState(false)
  const enabled = tenantAdmin && !lost
  function onLost() {
    setLost(true)
  }
  const { start: hours, now: time } = useOpening<{ id: string; name: string }>()
  const { start: invite, now: batch } = useOpening<undefined>()
  const waiting = <FormSkeleton label={t('placesLoading')} />
  const [directory] = useState(() => openDirectory(api.server))
  return (
    <>
      <DirectoryPage
        onHours={(member) => {
          hours(member, undefined)
        }}
        onInvite={(opener) => {
          invite(undefined, opener)
        }}
        onHandover={(member) => {
          handover.show({ member })
        }}
        api={directory}
        me={me}
        tenantAdmin={enabled}
        onTitle={places.onTitle}
        onBack={places.links.spaces.onFollow}
      />
      {enabled && handover.dialog}
      {enabled && (
        <Suspense fallback={waiting}>
          {time && (
            <HoursDialog waiting={waiting}>
              {(Dialog) => (
                <Dialog
                  key={time.number}
                  member={time.value}
                  open={time.open}
                  onLost={onLost}
                  onClose={time.onClose}
                  onClosed={time.onClosed}
                  returnFocus={time.returnFocus}
                />
              )}
            </HoursDialog>
          )}
          {batch && (
            <InvitationDialog waiting={waiting}>
              {(Dialog) => (
                <Dialog
                  key={batch.number}
                  open={batch.open}
                  onLost={onLost}
                  onClose={batch.onClose}
                  onClosed={batch.onClosed}
                  returnFocus={batch.returnFocus}
                />
              )}
            </InvitationDialog>
          )}
        </Suspense>
      )}
    </>
  )
}
