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
      setTried(true)
      if (problem === undefined) return true
      setFocus({})
      return false
    },
  }
}

export function NameField({
  name,
  disabled,
  onChange,
}: {
  readonly name: ReturnType<typeof useName>
  readonly disabled: boolean
  readonly onChange: () => void
}) {
  const t = useMessages()
  return (
    <Input
      label={t('placeName')}
      value={name.text}
      disabled={disabled}
      onChange={(text) => {
        name.change(text)
        onChange()
      }}
      error={name.problem}
      focusRequest={name.focus}
    />
  )
}
