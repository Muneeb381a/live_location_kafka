import type { Response, NextFunction } from 'express'
import jwt from 'jsonwebtoken'
import { config } from '../config/index.js'
import { UnauthorizedError, ForbiddenError } from '../errors/index.js'
import type { AuthRequest, UserPayload } from '../types/index.js'

export function requireAuth(req: AuthRequest, _res: Response, next: NextFunction): void {
    const token = (req.cookies as Record<string, string>)?.['token']
    if (!token) { next(new UnauthorizedError()); return }

    try {
        const user = jwt.verify(token, config.jwt.secret) as UserPayload
        if (!user.emailVerified) {
            next(new ForbiddenError('Email not verified. Check your inbox.'))
            return
        }
        req.user = user
        next()
    } catch {
        next(new UnauthorizedError('Invalid or expired session'))
    }
}

export function requireRole(...roles: string[]) {
    return (req: AuthRequest, _res: Response, next: NextFunction): void => {
        if (!req.user || !roles.some(r => req.user!.roles.includes(r))) {
            next(new ForbiddenError()); return
        }
        next()
    }
}
