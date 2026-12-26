import { SecuritySection } from '@aster/identity/security'
import { useRouter } from '@tanstack/react-router'
import { useState } from 'react'
import { openSecurity } from './server/security'
import { useFrame } from './surroundings'
import { usePassword } from './use-password'

export function PersonalSecurity() {
  const router = useRouter()
  const { api, signInError } = useFrame()
  const { openPassword, dialog } = usePassword()
  const [security] = useState(() => openSecurity(api.server))
  return (
    <>
      <SecuritySection
        api={security}
        openProvider={(href) => {
          void router.navigate({ href, reloadDocument: true })
        }}
        openPassword={openPassword}
        signInError={signInError}
      />
      {dialog}
    </>
  )
}
