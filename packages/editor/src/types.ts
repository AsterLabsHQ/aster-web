import type { MarkdownTextProps } from '@aster/markdown'
import type { ReactNode } from 'react'

export type MentionCandidate = {
  readonly id: string
  readonly name: string
  readonly kind: 'member' | 'agent'
  readonly src?: string
  // Tells two equal names apart, such as the team.
  readonly detail?: string
}

export type ComposerMessage = {
  // Markdown, never empty.
  readonly text: string
  // The ids of the people in the text, each one once.
  readonly mentions: readonly string[]
}

export type ComposerFormatId =
  | 'bold'
  | 'italic'
  | 'strike'
  | 'code'
  | 'link'
  | 'bulletList'
  | 'orderedList'
  | 'taskList'
  | 'blockquote'
  | 'codeBlock'

export type ComposerLabels = {
  readonly text: string
  readonly placeholder: string
  readonly send: string
  readonly save: string
  readonly cancel: string
  readonly loading: string
  readonly failed: string
  readonly retry: string
  readonly formats: string
  readonly format: Readonly<Record<ComposerFormatId, string>>
  readonly linkApply: string
  readonly linkInvalid: string
  readonly people: string
  readonly members: string
  readonly agents: string
  readonly nobody: string
  readonly tooMany: string
  readonly emptyTask: string
  readonly bytesLeft: (count: number) => string
  readonly bytesOver: (count: number) => string
  readonly agentNote: (names: readonly string[]) => string
  readonly markdown: MarkdownTextProps['labels']
}

export type CommentComposerProps = {
  // Read once. Another text needs another `key`.
  readonly text: string
  // At most once in 300 ms, and always before the composer goes away.
  readonly onTextChange: (text: string) => void
  readonly onSend: (message: ComposerMessage) => void
  // Only while correcting a comment.
  readonly onCancel?: (() => void) | undefined
  // The comment as it was sent, when `text` is a draft of its correction.
  readonly sent?: string | undefined
  readonly candidates: readonly MentionCandidate[]
  readonly avatar?: ReactNode
  readonly labels: ComposerLabels
}
