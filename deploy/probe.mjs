import assert from 'node:assert/strict'

export async function exchange(child, request, deadline) {
  const stdout = []
  let stderr = ''
  let failure
  child.stdout.on('data', (data) => stdout.push(data))
  child.stderr.on('data', (data) => {
    stderr += data
  })
  const fail = (error) => {
    failure ??= error
    if (child.pid && !child.killed) child.kill('SIGKILL')
  }
  for (const stream of [child, child.stdin, child.stdout, child.stderr])
    stream.on('error', fail)
  const closed = new Promise((resolve) => child.once('close', resolve))
  const timer = setTimeout(
    () => fail(Error('IMAGE_TIMEOUT')),
    Math.max(0, deadline - performance.now()),
  )
  // BusyBox nc can exit on EOF before the upstream responds.
  try {
    child.stdin.write(request)
  } catch (error) {
    fail(error)
  }
  const status = await closed.finally(() => clearTimeout(timer))
  if (failure) throw failure
  if (status !== 0) throw Error('IMAGE_CLIENT ' + status + ' ' + stderr.trim())
  return parseResponse(Buffer.concat(stdout))
}

export function parseResponse(bytes) {
  assert(bytes.length, 'IMAGE_EMPTY')
  const boundary = bytes.indexOf('\r\n\r\n')
  assert(boundary > 0, 'IMAGE_TRUNCATED headers')
  const headers = bytes.subarray(0, boundary).toString('latin1')
  const status = /^HTTP\/1\.[01] (\d{3}) /.exec(headers)
  assert(status, 'IMAGE_STATUS')
  const code = Number(status[1])
  const body = bytes.subarray(boundary + 4)
  assert(!/^Transfer-Encoding:/im.test(headers), 'IMAGE_FRAMING HTTP/1.0')
  const lengths = headers
    .split('\r\n')
    .filter((h) => /^Content-Length:/i.test(h))
  if (code === 304 || code === 204)
    assert(!body.length, 'IMAGE_UNEXPECTED_BODY')
  else if (lengths.length) {
    assert.equal(lengths.length, 1, 'IMAGE_FRAMING Content-Length')
    const length = /^Content-Length:\s*(\d+)$/i.exec(lengths[0])
    assert(length, 'IMAGE_FRAMING Content-Length')
    assert.equal(body.length, Number(length[1]), 'IMAGE_TRUNCATED body')
  }
  return { code, headers, body: body.toString() }
}
