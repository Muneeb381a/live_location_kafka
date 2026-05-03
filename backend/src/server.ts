import './config/index.js'
import { createServer } from 'node:http'
import { createExpressApplication } from './app.js'
import { setupSocketIO } from './sockets/index.js'
import { connectProducer } from './kafka/producer.js'
import { startBroadcastConsumer } from './kafka/consumers/broadcast.js'
import { startStoreConsumer } from './kafka/consumers/store.js'
import { getKeycloakClient } from './auth/keycloak.js'
import { config } from './config/index.js'
import { logger } from './utils/logger.js'

async function main(): Promise<void> {
    const app    = createExpressApplication()
    const server = createServer(app)
    const io     = setupSocketIO(server)
    app.locals['io'] = io

    await connectProducer()
        .catch(err => logger.warn('Kafka producer unavailable, location publishing disabled', { error: String(err) }))

    await startBroadcastConsumer(io)
        .catch(err => logger.warn('Broadcast consumer unavailable', { error: String(err) }))

    await startStoreConsumer()
        .catch(err => logger.warn('Store consumer unavailable', { error: String(err) }))

    server.listen(config.app.port, () =>
        logger.info('server started', { port: config.app.port })
    )

    getKeycloakClient()
        .then(() => logger.info('keycloak client ready'))
        .catch(err => logger.warn('keycloak not reachable at startup (will retry)', { error: (err as Error).message }))
}

main().catch(err => { console.error(err); process.exit(1) })
