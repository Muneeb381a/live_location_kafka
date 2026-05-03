import type { Request, Response, NextFunction } from 'express'
import { AppError, TooManyRequestsError } from '../errors/index.js'
import { logger } from '../utils/logger.js'

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction): void {
    if (err instanceof AppError) {
        if (err instanceof TooManyRequestsError) {
            res.setHeader('Retry-After', String(err.retryAfter))
        }
        if (err.statusCode >= 500) {
            logger.error(err.message, { stack: err.stack })
        }
        res.status(err.statusCode).json({ error: err.message, code: err.code })
        return
    }

    logger.error('Unhandled error', { error: String(err) })
    res.status(500).json({ error: 'Internal server error', code: 'INTERNAL_ERROR' })
}

export function notFoundHandler(_req: Request, res: Response): void {
    res.status(404).json({ error: 'Not found', code: 'NOT_FOUND' })
}
