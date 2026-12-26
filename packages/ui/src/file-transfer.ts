import type { DragEvent } from 'react'

// An empty file cannot go to the server, and a folder looks like one.
function filled(files: Iterable<File>) {
  return [...files].filter(({ size }) => size > 0)
}

export function takeFiles({ files }: Pick<HTMLInputElement, 'files'>) {
  return filled(files ?? [])
}

export function bringsFiles({ dataTransfer }: Pick<DragEvent, 'dataTransfer'>) {
  return dataTransfer.types.includes('Files')
}

export function droppedFiles({
  dataTransfer,
}: Pick<DragEvent, 'dataTransfer'>) {
  return filled(dataTransfer.files)
}
