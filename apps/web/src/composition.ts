import { Session } from '@aster/identity'
import { loadConfig } from '@aster/transport'

export async function bootstrap() {
  const config = await loadConfig()
  return { config, session: new Session() }
}
