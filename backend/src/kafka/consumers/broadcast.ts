import type { Server } from 'socket.io'
import { kafka } from '../index.js'
import { config } from '../../config/index.js'
import { logger } from '../../utils/logger.js'
import type { LocationEvent } from '../producer.js'

export async function startBroadcastConsumer(io: Server): Promise<void> {
    const consumer = kafka.consumer({ groupId: config.kafka.groupIdBroadcast })
    await consumer.connect()
    await consumer.subscribe({ topic: config.kafka.topic, fromBeginning: false })

    await consumer.run({
        eachMessage: async ({ message }) => {
            try {
                if (!message.value) return
                const event = JSON.parse(message.value.toString()) as LocationEvent
                io.emit('receive-location', event)
            } catch (err) {
                logger.error('Broadcast consumer error', { error: String(err) })
            }
        }
    })

    logger.info('Kafka broadcast consumer started')
}
