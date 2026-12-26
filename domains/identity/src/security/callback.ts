import type { useMessages } from '@aster/i18n/identity'

// The browser brings this code back in the address. Never display its raw value.
export function providerFailure(
  t: ReturnType<typeof useMessages>,
  code: string,
) {
  switch (code) {
    case 'identity_connection_not_found':
      return t('methodGone')
    case 'identity_provider_unavailable':
      return t('methodUnavailable')
    case 'identity_key_not_configured':
      return t('methodNotConfigured')
    case 'invalid_connection_sign_in':
      return t('methodInvalid')
    case 'identity_provider_failed':
      return t('methodProviderFailed')
    case 'identity_not_linked':
      return t('methodNotLinked')
    case 'identity_link_required':
      return t('methodLinkRequired')
    case 'identity_already_linked':
      return t('methodAlreadyLinked')
    case 'stale_identity_connection':
      return t('methodChanged')
    case 'member_identity_not_bound':
      return t('methodNotBound')
    default:
      return t('recordFailed')
  }
}
