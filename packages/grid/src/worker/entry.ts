import { parseClipboard } from './paste'
import { supported, type Message } from './protocol'

function receive(event: MessageEvent<Message>) {
  const data = event.data
  if (!supported(data.protocolVersion) || data.type !== 'parse') return
  const { input, ...job } = data
  const document =
    Date.now() <= job.deadline ? parseClipboard(input) : undefined
  postMessage({ ...job, type: 'result', document } satisfies Message)
}
addEventListener('message', receive)
