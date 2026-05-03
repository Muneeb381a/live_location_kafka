import type { Request, Response } from 'express'
import { getLocationHistory } from '../services/locationService.js'

export async function getHistory(req: Request, res: Response): Promise<void> {
    const limit = Math.min(parseInt((req.query['limit'] as string | undefined) ?? '100', 10), 500)
    const history = await getLocationHistory(limit)
    res.json(history)
}
