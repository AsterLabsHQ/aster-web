import { Session } from '@aster/identity'
import { loadConfig } from '@aster/transport'

export async function bootstrap() {
  const config = await loadConfig()
  // No session adapter is installed until a verified contract is available.
  return { config, session: new Session() }
}
