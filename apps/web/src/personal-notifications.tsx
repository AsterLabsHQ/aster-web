import { NotificationPreferences } from '@aster/inbox/preferences'
import { useAllProjects } from '@aster/spaces'
import { useState } from 'react'
import { openPreferences } from './server/preferences'
import { useFrame } from './surroundings'

export function PersonalNotifications() {
  const { api, places } = useFrame()
  const [preferences] = useState(() => openPreferences(api.server))
  const projects = useAllProjects(places.api)
  return <NotificationPreferences api={preferences} projects={projects} />
}
