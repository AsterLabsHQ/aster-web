import { PartLoader } from '../part-loader'
import { filesValue, idsIn } from '../values'
import { filesControl } from './files-part'
import { missing, type FieldKind } from './kind'

// The ids of the value are the ids of files. The server names them in another answer.
export function filesKind(): FieldKind {
  return {
    icon: 'Paperclip',
    place: 'files',
    display: (value, { t }) => {
      const count = idsIn(value).length
      return count === 0
        ? undefined
        : { kind: 'text', text: t('fileCount', { count }) }
    },
    problem: (value, field, t) => {
      if (value?.kind === 'files' && value.unsent) return t('fileWaiting')
      return value ? undefined : missing(field, t)
    },
    tidy: (value) =>
      value?.kind === 'files' && !value.unsent
        ? filesValue([...value.ids, ...(value.added ?? [])])
        : value,
    // The server only tells whether there are any, and the bar cannot ask that yet.
    queries: () => [],
    column: { width: 120 },
    // The section of the field adds and removes files in place.
    editor: () => null,
    control: (props) => <PartLoader part={filesControl} context={props} />,
  }
}
