import { SectionTitle } from './block'
import { FileDrop, FileButton, type ChosenFile } from './file-input'
import { FileList, type FileItem } from './file-list'
import { FormControl } from './form-control'

type FileGroupProps = {
  readonly files: readonly FileItem[]
  readonly emptyText: string
  readonly onOpen?: ((id: string) => void) | undefined
}
// How a person adds files. Without it, they can only read.
export type FileAdding = {
  readonly label: string
  // Shown while somebody holds files above the list.
  readonly drop: string
  readonly disabled?: boolean | undefined
  readonly onAdd: (files: readonly ChosenFile[]) => void
}

function Files({
  label,
  files,
  emptyText,
  onOpen,
}: FileGroupProps & { readonly label: string }) {
  if (files.length === 0)
    return <p className="text-body text-placeholder">{emptyText}</p>
  return <FileList label={label} files={files} onOpen={onOpen} />
}

// The files of one field, as a section of an item.
export function FileSection({
  title,
  adding,
  files,
  emptyText,
  onOpen,
}: FileGroupProps & {
  readonly title: string
  readonly adding?: FileAdding | undefined
}) {
  return (
    <FileDrop
      label={adding?.drop ?? ''}
      onDrop={adding?.disabled === true ? undefined : adding?.onAdd}
    >
      <section className="grid gap-2">
        <div className="flex min-h-control-sm items-center gap-2">
          <SectionTitle level={3}>{title}</SectionTitle>
          {adding && (
            <FileButton
              compact
              label={adding.label}
              disabled={adding.disabled}
              onChoose={adding.onAdd}
            />
          )}
        </div>
        <Files
          label={title}
          files={files}
          emptyText={emptyText}
          onOpen={onOpen}
        />
      </section>
    </FileDrop>
  )
}

// The files of one field, in a form.
export function FileField({
  label,
  error,
  focusRequest,
  adding,
  files,
  emptyText,
  onOpen,
}: FileGroupProps & {
  readonly label: string
  readonly error?: string | undefined
  readonly focusRequest?: object | undefined
  readonly adding: FileAdding
}) {
  return (
    <FormControl group label={label} error={error}>
      {({ busy }) => (
        <FileDrop
          label={adding.drop}
          onDrop={busy || adding.disabled === true ? undefined : adding.onAdd}
        >
          <div className="grid gap-2">
            <div className="flex">
              <FileButton
                label={adding.label}
                disabled={busy || adding.disabled === true}
                focusRequest={focusRequest}
                onChoose={adding.onAdd}
              />
            </div>
            <Files
              label={label}
              files={files}
              emptyText={emptyText}
              onOpen={onOpen}
            />
          </div>
        </FileDrop>
      )}
    </FormControl>
  )
}
