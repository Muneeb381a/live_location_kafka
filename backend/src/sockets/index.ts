import { Server } from 'socket.io'
import type { Server as HttpServer } from 'node:http'
import jwt from 'jsonwebtoken'
import { config } from '../config/index.js'
import { publishLocation } from '../kafka/producer.js'
import { logger } from '../utils/logger.js'
import type { UserPayload } from '../types/index.js'

const THROTTLE_MS = 1000

function parseCookies(header: string): Record<string, string> {
    return header.split(';').reduce<Record<string, string>>((acc, pair) => {
        const idx = pair.indexOf('=')
        if (idx === -1) return acc
        acc[pair.slice(0, idx).trim()] = decodeURIComponent(pair.slice(idx + 1).trim())
        return acc
    }, {})
}

const lastSeen    = new Map<string, number>()
const activeUsers = new Map<string, string>()

export function setupSocketIO(server: HttpServer): Server {
    const io = new Server(server, {
        cors:       { origin: new URL(config.app.frontendUrl).origin, credentials: true },
        transports: ['polling', 'websocket']
    })

    io.use((socket, next) => {
        const cookieHeader = socket.handshake.headers.cookie
        if (!cookieHeader) { next(new Error('Unauthorized')); return }

        const token = parseCookies(cookieHeader)['token']
        if (!token) { next(new Error('Unauthorized')); return }

        try {
            const user = jwt.verify(token, config.jwt.secret) as UserPayload
            if (!user.emailVerified) { next(new Error('Email not verified')); return }
            socket.data['user'] = user
            next()
        } catch {
            next(new Error('Invalid token'))
        }
    })

    io.on('connection', (socket) => {
        const user = socket.data['user'] as UserPayload
        const username = user.firstName + (user.lastName ? ` ${user.lastName}` : '')
        logger.info('socket connected', { userId: user.id })

        activeUsers.set(user.id, socket.id)
        io.emit('users:count', { count: activeUsers.size })

        socket.on('send-location', (data: unknown) => {
            if (
                typeof data !== 'object' || data === null ||
                typeof (data as Record<string, unknown>)['lat'] !== 'number' ||
                typeof (data as Record<string, unknown>)['lng'] !== 'number'
            ) return

            const { lat, lng } = data as { lat: number; lng: number }

            if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return

            const now  = Date.now()
            const last = lastSeen.get(user.id) ?? 0
            if (now - last < THROTTLE_MS) return
            lastSeen.set(user.id, now)

            void publishLocation({ userId: user.id, username, lat, lng, timestamp: now })
        })

        socket.on('disconnect', () => {
            logger.info('socket disconnected', { userId: user.id })
            if (activeUsers.get(user.id) === socket.id) {
                activeUsers.delete(user.id)
                lastSeen.delete(user.id)
            }
            io.emit('users:count', { count: activeUsers.size })
            io.emit('user:left', { userId: user.id })
        })
    })

    return io
}
