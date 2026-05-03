import { kafka } from './index.js'
import { config } from '../config/index.js'
import { logger } from '../utils/logger.js'

export interface LocationEvent {
    userId:    string
    username:  string
    lat:       number
    lng:       number
    timestamp: number
}

const producer = kafka.producer()
let connected = false

export async function connectProducer(): Promise<void> {
    await producer.connect()
    connected = true
    logger.info('Kafka producer connected')
}

export async function publishLocation(event: LocationEvent): Promise<void> {
    if (!connected) {
        logger.warn('Kafka producer not connected, skipping publish')
        return
    }
    await producer.send({
        topic:    config.kafka.topic,
        messages: [{ key: event.userId, value: JSON.stringify(event) }]
    })
}

export async function disconnectProducer(): Promise<void> {
    if (connected) {
        await producer.disconnect()
        connected = false
    }
}
