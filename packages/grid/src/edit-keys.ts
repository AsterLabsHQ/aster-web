export type EditKeyInput = {
  readonly key: string
  readonly ctrlKey?: boolean | undefined
  readonly metaKey?: boolean | undefined
  readonly altKey?: boolean | undefined
  readonly shiftKey?: boolean | undefined
  readonly isComposing?: boolean | undefined
  readonly keyCode?: number | undefined
}

export function isImeKeyEvent(input: EditKeyInput, composing = false): boolean {
  return (
    composing ||
    input.isComposing === true ||
    input.key === 'Process' ||
    input.key === 'Dead' ||
    input.keyCode === 229
  )
}

export function isPrintableEditKey(
  input: EditKeyInput,
  composing = false,
): boolean {
  if (isImeKeyEvent(input, composing)) return false
  if (input.ctrlKey === true || input.metaKey === true || input.altKey === true)
    return false
  return input.key.length === 1 && input.key !== ' '
}

export function isEnterCommitAllowed(
  input: EditKeyInput,
  composing: boolean,
): boolean {
  return (
    input.key === 'Enter' &&
    !composing &&
    input.isComposing !== true &&
    input.keyCode !== 229
  )
}

export function isEscapeCancelledByIme(
  input: EditKeyInput | undefined,
  composing: boolean | undefined,
): boolean {
  return (
    composing === true || input?.isComposing === true || input?.keyCode === 229
  )
}
