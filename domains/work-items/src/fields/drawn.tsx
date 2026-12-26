import type { GridOptionChoice } from '@aster/grid'
import { Inline, Tag, TextLink } from '@aster/ui'
import type { ReactNode } from 'react'
import { PersonAvatar } from '../person-avatar'
import { toTag } from './tags'
import type { FieldDisplay } from './kind'

function Tags({ options }: { options: readonly GridOptionChoice[] }) {
  return (
    <Inline className="items-center gap-1">
      {options.map(({ id, hue, label, variant }) => (
        <Tag key={id} hue={hue} variant={variant}>
          {label}
        </Tag>
      ))}
    </Inline>
  )
}

// How one value looks. No component: `Field` shows a cut text in full when it gets the plain text.
export function drawn(display: FieldDisplay): ReactNode {
  switch (display.kind) {
    case 'text':
    case 'number':
    case 'date':
      return display.text
    case 'link':
      return <TextLink href={display.href}>{display.href}</TextLink>
    case 'options':
      return <Tags options={display.options} />
    case 'words':
      return <Tags options={display.words.map(toTag)} />
    case 'flag':
      return display.choice.label
    case 'people':
      return (
        <Inline className="items-center gap-2">
          {display.people.map((person) => (
            <Inline key={person.id} className="items-center gap-1">
              <PersonAvatar person={person} />
              {person.label}
            </Inline>
          ))}
        </Inline>
      )
  }
}
