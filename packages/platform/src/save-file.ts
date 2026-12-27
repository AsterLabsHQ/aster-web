import { timeoutManager } from '@tanstack/react-query'

// The server sent the bytes themselves, so there is no signed address to follow.
export function saveFile(file: Blob, name: string) {
  const link = document.createElement('a')
  const url = URL.createObjectURL(file)
  link.href = url
  link.download = name
  link.click()
  // The browser reads the address after this call.
  timeoutManager.setTimeout(() => {
    URL.revokeObjectURL(url)
  }, 0)
}
