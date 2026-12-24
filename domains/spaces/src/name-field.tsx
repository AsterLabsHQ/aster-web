import { useMessages } from '@aster/i18n'
import { Input } from '@aster/ui'
import { useState } from 'react'

const mostCharacters = 120

// The name of a space or a project while somebody writes it.
export function useName() {
  const t = useMessages()
  const [text, setText] = useState('')
  const [tried, setTried] = useState(false)
  const [focus, setFocus] = useState<object>()
  const name = text.trim()
  const problem =
    name === ''
      ? t('placeNameRequired')
      : name.length > mostCharacters
        ? t('textMost', { most: mostCharacters })
        : undefined
  return {
    text,
    name,
    problem: tried ? problem : undefined,
    focus,
    change: setText,
    // Whether the form can go. If not, the field says why.
    check: () => {
      setTried(problem !== undefined)
      if (problem !== undefined) setFocus({})
      return problem === undefined
    },
    ask: () => {
      setFocus({})
    },
  }
}

export function NameField({
  name,
  onChange,
}: {
  readonly name: ReturnType<typeof useName>
  readonly onChange: () => void
}) {
  const t = useMessages()
  return (
    <Input
      label={t('placeName')}
      value={name.text}
      onChange={(text) => {
        name.change(text)
        onChange()
      }}
      error={name.problem}
      focusRequest={name.focus}
    />
  )
}
