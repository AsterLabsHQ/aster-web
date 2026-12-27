import { PanoramaBin } from '@aster/panoramas'
import { useSpaces } from '@aster/spaces'
import { useState } from 'react'
import { openPanoramaBin } from './server/panoramas'
import { useFrame } from './surroundings'

export function ViewsInBin() {
  const { api, places } = useFrame()
  const [bin] = useState(() => openPanoramaBin(api.server))
  const spaces = useSpaces(places.api)
  return (
    <PanoramaBin api={bin} spaces={spaces} linkTo={places.links.panorama} />
  )
}
