import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const lines = readFileSync(
  new URL('./nginx/headers.conf', import.meta.url),
  'utf8',
)
  .trim()
  .split(/\r?\n/)
export const headers = Object.fromEntries(
  lines.map((line) => {
    const [, key, value] = /^add_header ([\w-]+) "([^"]+)" always;$/.exec(line)
    return [key, value]
  }),
)
assert.equal(lines.length, 5)
assert.equal(headers['Referrer-Policy'], 'no-referrer')
assert.equal(headers['X-Content-Type-Options'], 'nosniff')
assert.equal(headers['Cross-Origin-Opener-Policy'], 'same-origin')
// Review this inventory separately from the served configuration when updating browsers.
const denied =
  `accelerometer all-screens-capture ambient-light-sensor aria-notify attribution-reporting
autofill autoplay bluetooth browsing-topics camera captured-surface-control
ch-dpr ch-device-memory ch-downlink ch-ect ch-prefers-color-scheme
ch-prefers-reduced-motion ch-prefers-reduced-transparency ch-rtt ch-save-data
ch-ua ch-ua-arch ch-ua-bitness ch-ua-high-entropy-values ch-ua-platform ch-ua-model
ch-ua-mobile ch-ua-form-factors ch-ua-full-version ch-ua-full-version-list
ch-ua-platform-version ch-ua-wow64 ch-viewport-height ch-viewport-width ch-width
clipboard-read clipboard-write compute-pressure controlled-frame cross-origin-isolated
deferred-fetch deferred-fetch-minimal device-attributes digital-credentials-create
digital-credentials-get direct-sockets direct-sockets-multicast display-capture
document-domain encrypted-media fullscreen gamepad geolocation gyroscope
haptics hid identity-credentials-get idle-detection keyboard-map language-detector
language-model local-fonts local-network local-network-access loopback-network
magnetometer microphone midi on-device-speech-recognition otp-credentials
payment picture-in-picture private-state-token-issuance private-state-token-redemption
publickey-credentials-create publickey-credentials-get publickey-credentials-remote-client-data-json
rewriter screen-wake-lock semantic-embedder serial smart-card speaker-selection
storage-access sub-apps summarizer sync-xhr tools translator unbounded-element
unload usb usb-unrestricted web-app-installation webnn web-printing web-share
window-management writer xr-spatial-tracking`.split(/\s+/)
export function checkPermissions(value) {
  const actual = value.split(', ')
  const expected = new Set(denied)
  for (const entry of actual) {
    const feature = entry.split('=')[0]
    assert(
      entry === feature + '=()' && expected.delete(feature),
      'IMAGE_PERMISSION headers.conf ' + feature,
    )
  }
  assert(
    !expected.size,
    'IMAGE_PERMISSION headers.conf ' + [...expected].join(', '),
  )
}
checkPermissions(headers['Permissions-Policy'])
const csp = headers['Content-Security-Policy'].split('; ')
for (const key of [
  'default',
  'script',
  'connect',
  'img',
  'font',
  'style',
  'worker',
])
  assert(csp.includes(key + "-src 'self'"))
for (const directive of [
  "object-src 'none'",
  "frame-src 'none'",
  "media-src 'none'",
  "base-uri 'none'",
  "frame-ancestors 'none'",
  "form-action 'self'",
])
  assert(csp.includes(directive))
assert.equal(csp.length, 13)
