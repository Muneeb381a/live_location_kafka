import { kafka } from '../index.js'
import { config } from '../../config/index.js'
import { logger } from '../../utils/logger.js'
import type { LocationEvent } from '../producer.js'
import { db } from '../../db/client.js'
import { locationHistoryTable } from '../../db/schema.js'

const MAX_MEMORY = 1000
const memoryStore: LocationEvent[] = []

export function getMemoryHistory(): LocationEvent[] {
    return [...memoryStore]
}

export async function startStoreConsumer(): Promise<void> {
    const consumer = kafka.consumer({ groupId: config.kafka.groupIdStore })
    await consumer.connect()
    await consumer.subscribe({ topic: config.kafka.topic, fromBeginning: false })

    await consumer.run({
        eachMessage: async ({ message }) => {
            try {
                if (!message.value) return
                const event = JSON.parse(message.value.toString()) as LocationEvent

                try {
                    await db.insert(locationHistoryTable).values({
                        userId:    event.userId,
                        username:  event.username,
                        lat:       event.lat,
                        lng:       event.lng,
                        timestamp: new Date(event.timestamp)
                    })
                } catch {
                    memoryStore.push(event)
                    if (memoryStore.length > MAX_MEMORY) memoryStore.shift()
                }
            } catch (err) {
                logger.error('Store consumer error', { error: String(err) })
            }
        }
    })

    logger.info('Kafka store consumer started')
}
