async function timeout(r) {
  await new Promise((resolve) => setTimeout(resolve, 3000))
  r.return(200, '{}')
}
function chunks(r) {
  r.status = 409
  r.headersOut['Content-Type'] = 'application/problem+json'
  r.sendHeader()
  r.send('{"code":"stale_')
  r.send(
    'revision","message":"Conflict","requestId":"req","details":{"source":"split"}}',
  )
  r.finish()
}
export default { timeout, chunks }
