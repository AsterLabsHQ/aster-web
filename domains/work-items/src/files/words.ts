import { useMessages, type Message } from '@aster/i18n/work-items'
import type { FileReason, FileRefusal } from './api'

const refusals: Readonly<Record<FileRefusal, Message>> = {
  tooLarge: 'fileTooLarge',
  quota: 'fileQuota',
  busy: 'fileBusy',
  name: 'fileNameRefused',
  forbidden: 'recordForbidden',
  gone: 'fileGone',
  failed: 'fileFailed',
}

// A decimal place helps only below ten.
function rounded(value: number) {
  return value < 10 ? Math.round(value * 10) / 10 : Math.round(value)
}

export function useFileWords() {
  const t = useMessages()
  return {
    size: (bytes: number) => {
      if (bytes < 1000) return t('fileBytes', { count: bytes })
      if (bytes < 1e6) return t('fileKilobytes', { size: rounded(bytes / 1e3) })
      if (bytes < 1e9) return t('fileMegabytes', { size: rounded(bytes / 1e6) })
      return t('fileGigabytes', { size: rounded(bytes / 1e9) })
    },
    refusal: (reason: FileReason) =>
      typeof reason === 'string' ? t(refusals[reason]) : reason.text,
    // Why a file that the server has does not open.
    openRefusal: (reason: FileRefusal) =>
      t(reason === 'failed' ? 'recordFailed' : refusals[reason]),
  }
}
