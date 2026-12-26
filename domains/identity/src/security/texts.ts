import type { useMessages } from '@aster/i18n/identity-settings'
import type { DeviceSession, Removal, SecurityRefusal } from '../data/security'

type Translate = ReturnType<typeof useMessages>

// A login name and an organization-wide policy do not prove a password exists.
export function passwordSession({ current, method }: DeviceSession) {
  return current && (method === 'password' || method === 'password_setup')
}

// The session has a sign-in time and a method. Neither identifies the browser.
export function deviceName(
  t: Translate,
  { current, method }: DeviceSession,
  time: string,
  expiry: string,
) {
  return {
    name: current ? t('deviceThis') : t('deviceSignedIn', { time }),
    meta:
      method === 'password'
        ? t('signInPassword')
        : method === 'password_setup'
          ? t('deviceInvitation')
          : undefined,
    detail: current
      ? t('deviceTimes', { time, expiry })
      : t('deviceExpiry', { expiry }),
  }
}

export function questionText(t: Translate, action: Removal) {
  switch (action.kind) {
    case 'session':
      return {
        title: t('deviceEndQuestion'),
        description: t('deviceEndDetail', { time: action.time }),
        confirm: t('deviceEnd'),
      }
    case 'others':
      return {
        title: t('devicesEndQuestion'),
        description: t('devicesEndDetail'),
        confirm: t('deviceEnd'),
      }
    case 'link':
      return {
        title: t('methodDisconnectQuestion', { name: action.name }),
        description: t('methodDisconnectDetail', { name: action.name }),
        confirm: t('methodDisconnect'),
      }
  }
}

export function refusalText(t: Translate, reason: SecurityRefusal) {
  switch (reason) {
    case 'last':
      return t('methodLast')
    case 'current':
      return t('deviceCurrent')
    case 'unavailable':
      return t('methodUnavailable')
    case 'forbidden':
      return t('securityRefused')
    case 'failed':
      return t('recordFailed')
  }
}
