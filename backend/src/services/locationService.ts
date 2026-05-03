import { desc } from 'drizzle-orm'
import { db } from '../db/client.js'
import { locationHistoryTable } from '../db/schema.js'
import { getMemoryHistory } from '../kafka/consumers/store.js'

export async function getLocationHistory(limit: number) {
    try {
        return await db.select()
            .from(locationHistoryTable)
            .orderBy(desc(locationHistoryTable.timestamp))
            .limit(limit)
    } catch {
        return getMemoryHistory().slice(-limit).reverse()
    }
}
