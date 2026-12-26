import type { useMessages } from '@aster/i18n/identity-settings'
import type { DirectoryRefusal, TenantRole } from '../data/directory'
import { maxNameLength, type LoginFault, type NameFault } from './login'

type Translate = ReturnType<typeof useMessages>

export function roleText(t: Translate, role: TenantRole) {
  switch (role) {
    case 'owner':
      return {
        label: t('directoryOwner'),
        description: t('directoryOwnerDetail'),
      }
    case 'admin':
      return {
        label: t('memberAdmin'),
        description: t('directoryAdminDetail'),
      }
    case 'member':
      return {
        label: t('memberPlain'),
        description: t('directoryMemberDetail'),
      }
  }
}

export function refusalText(t: Translate, refusal: DirectoryRefusal): string {
  switch (refusal) {
    case 'ownerOnly':
      return t('directoryOwnerOnly')
    case 'signInAgain':
      return t('directorySignInAgain')
    case 'forbidden':
      return t('directoryForbidden')
    case 'gone':
      return t('memberGone')
    case 'loginTaken':
      return t('directoryLoginTaken')
    case 'lastOwner':
      return t('directoryLastOwner')
    case 'humanOwner':
      return t('directoryHumanOwner')
    case 'lastSpaceAdmin':
      return t('directoryLastSpaceAdmin')
    case 'lastProjectAdmin':
      return t('directoryLastProjectAdmin')
    case 'loginRequired':
      return t('directoryLoginRequired')
    case 'inactive':
      return t('directoryInactive')
    case 'loginInvalid':
      return t('directoryLoginInvalid')
    case 'nameInvalid':
      return t('directoryNameInvalid')
    case 'failed':
      return t('recordFailed')
  }
}

export function loginFaultText(t: Translate, fault: LoginFault): string {
  switch (fault) {
    case 'required':
      return t('directoryLoginMissing')
    case 'short':
      return t('directoryLoginShort')
    case 'long':
      return t('directoryLoginLong')
    case 'start':
      return t('directoryLoginStart')
    case 'chars':
      return t('directoryLoginChars')
  }
}

export function nameFaultText(t: Translate, fault: NameFault): string {
  switch (fault) {
    case 'required':
      return t('placeNameRequired')
    case 'long':
      return t('textMost', { most: maxNameLength })
  }
}
