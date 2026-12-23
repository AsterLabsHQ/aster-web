import { Composer } from './composer'
import type { CommentComposerProps } from './types'

export function CommentComposer(props: CommentComposerProps) {
  return <Composer composer={props} />
}
