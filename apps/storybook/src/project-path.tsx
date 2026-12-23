import { Breadcrumb } from '@aster/ui'
import { useMessages } from '@aster/i18n/stories'
import { useState } from 'react'
export function ProjectPath({
  label,
  staticRoot = false,
}: {
  label?: string
  staticRoot?: boolean
}) {
  const t = useMessages()
  const [depth, setDepth] = useState(4)
  const items = [
    t('pathTeam'),
    t('pathProjects'),
    t('pathApp'),
    t('pathSettings'),
  ]
    .slice(0, depth)
    .map((text, index) =>
      staticRoot && index === 0
        ? { id: String(index), text }
        : {
            id: String(index),
            text,
            onSelect: () => {
              setDepth(index + 1)
            },
          },
    )
  return (
    <Breadcrumb
      label={label ?? t('pathLabel')}
      more={t('pathMore')}
      items={items}
    />
  )
}
