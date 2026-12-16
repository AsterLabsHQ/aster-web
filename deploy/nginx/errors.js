// Error bodies are bounded and validated as one document across chunk boundaries.
function headers(r) {
  if (r.status < 400) return
  const type = r.headersOut['Content-Type'] || ''
  r.variables.error_mode =
    /^application\/(?:[\w.-]+\+)?json(?:\s*;\s*charset\s*=\s*(?:utf-8|"utf-8"))?$/i.test(
      type,
    ) && !r.headersOut['Content-Encoding']
      ? 'check'
      : 'reject'
  delete r.headersOut['Content-Length']
  delete r.headersOut['Content-Encoding']
  delete r.headersOut['ETag']
  r.headersOut['Content-Type'] = 'application/json'
}

function object(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function body(r, data, flags) {
  if (r.status < 400) {
    r.sendBuffer(data, flags)
    return
  }
  if (r.variables.error_mode === 'check') {
    const previous = r.rawVariables.error_body
    if (previous.length + data.length > 65536) r.variables.error_mode = 'reject'
    else r.rawVariables.error_body = Buffer.concat([previous, data])
  }
  if (!flags.last) return
  if (r.variables.error_mode === 'check') {
    const bytes = r.rawVariables.error_body
    const text = bytes.toString('utf8')
    let parsed
    try {
      parsed = JSON.parse(text)
    } catch (error) {
      parsed = null
    }
    if (
      object(parsed) &&
      typeof parsed.code === 'string' &&
      typeof parsed.message === 'string' &&
      (parsed.requestId === undefined ||
        typeof parsed.requestId === 'string') &&
      (parsed.details === undefined || object(parsed.details)) &&
      Buffer.from(text).equals(bytes)
    ) {
      r.sendBuffer(bytes, flags)
      return
    }
  }
  r.sendBuffer('{"code":"gateway_error","message":"Gateway error"}', flags)
}
export default { headers, body }
