import { useMessages } from '@aster/i18n/item-workflow'
import { Button, Description, SearchSelect } from '@aster/ui'
import { useState } from 'react'
import { usePickerLabels } from '../picker-labels'
import { lineState, type LineChoice, type LineForm } from './lines'

export function useLineChoice(
  typeId: string,
  form: LineForm | undefined,
  required: boolean,
) {
  const [drafts, setDrafts] = useState<ReadonlyMap<string, LineChoice>>(
    new Map(),
  )
  const [attempt, setAttempt] = useState<{ typeId: string }>()
  const choice = drafts.get(typeId)
  const state = lineState(form, choice, required)
  function choose(next: LineChoice | undefined) {
    setDrafts((previous) => {
      const nextDrafts = new Map(previous)
      if (next === undefined) nextDrafts.delete(typeId)
      else nextDrafts.set(typeId, next)
      return nextDrafts
    })
    setAttempt(undefined)
  }
  return {
    choice,
    state,
    choose,
    required,
    focus: attempt?.typeId === typeId ? attempt : undefined,
    accept: () => {
      if (!state.lost && !state.missing && !state.issue) return true
      setAttempt({ typeId })
      return false
    },
    clear: () => {
      setDrafts(new Map())
      setAttempt(undefined)
    },
  }
}

export function LinePicker({
  line,
}: {
  readonly line: ReturnType<typeof useLineChoice>
}) {
  const t = useMessages()
  const { labels } = usePickerLabels()
  const { choice, state, choose, required, focus } = line
  const { visible, items, picked, lost, issue, missing } = state
  const error = lost
    ? t('lineUnavailable')
    : issue
      ? t('lineDefaultIssue')
      : missing && focus
        ? t('lineRequired')
        : undefined
  return (
    <>
      {visible ? (
        <SearchSelect
          label={t('lineLabel')}
          placeholder={t('lineNone')}
          items={items}
          labels={labels}
          allowClear={!required}
          error={error}
          focusRequest={focus}
          value={picked ?? null}
          onValueChange={choose}
        />
      ) : (
        error !== undefined && <Description>{error}</Description>
      )}
      {choice && (lost || choice.label !== picked?.label) && (
        <Description>
          {t('createLineUpdated', { name: choice.label })}
        </Description>
      )}
      {lost && (
        <Button
          size="sm"
          onClick={() => {
            choose(undefined)
          }}
        >
          {t('lineUseCurrent')}
        </Button>
      )}
      {issue && visible && !required && (
        <Button
          size="sm"
          onClick={() => {
            choose(null)
          }}
        >
          {t('lineNone')}
        </Button>
      )}
    </>
  )
}
