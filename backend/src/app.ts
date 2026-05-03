import express from 'express'
import cookieParser from 'cookie-parser'
import cors from 'cors'
import { config } from './config/index.js'
import { requestLogger } from './middlewares/requestLogger.js'
import { errorHandler, notFoundHandler } from './middlewares/errorHandler.js'
import authRouter from './routes/auth.js'
import locationRouter from './routes/location.js'

export function createExpressApplication() {
    const app = express()
    const frontendOrigin = new URL(config.app.frontendUrl).origin

    app.use(cors({ origin: frontendOrigin, credentials: true }))
    app.use(cookieParser())
    app.use(express.json())
    app.use(requestLogger)

    app.use('/auth',           authRouter)
    app.use('/api/locations',  locationRouter)

    app.get('/api/health', (_req, res) => res.json({ ok: true }))
    app.get('/',           (_req, res) => res.json({ message: 'Live Location Tracker' }))

    app.use(notFoundHandler)
    app.use(errorHandler)

    return app
}
