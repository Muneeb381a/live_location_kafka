import { Router } from 'express'
import { generators } from 'openid-client'
import jwt from 'jsonwebtoken'
import type { Response, Request } from 'express'
import type { IncomingMessage } from 'node:http'
import { eq } from 'drizzle-orm'
import { config } from '../config/index.js'
import { getKeycloakClient } from '../auth/keycloak.js'
import { db } from '../db/client.js'
import { userTable } from '../db/schema.js'
import { requireAuth } from '../middlewares/auth.js'
import { logger } from '../utils/logger.js'
import type { AuthRequest } from '../types/index.js'

const router = Router()
const REDIRECT_URI = () => `${config.app.backendUrl}/auth/callback`

router.get('/login', async (_req: Request, res: Response) => {
    try {
        const client = await getKeycloakClient()
        const state = generators.state()
        const codeVerifier = generators.codeVerifier()
        const codeChallenge = generators.codeChallenge(codeVerifier)

        const pending = jwt.sign({ state, codeVerifier }, config.jwt.secret, { expiresIn: '10m' })
        res.cookie('oidc_pending', pending, {
            httpOnly: true,
            secure: config.app.nodeEnv === 'production',
            sameSite: 'lax',
            maxAge: 10 * 60 * 1000
        })

        res.redirect(client.authorizationUrl({
            scope: 'openid email profile',
            state,
            code_challenge: codeChallenge,
            code_challenge_method: 'S256'
        }))
    } catch (err) {
        logger.error('Login init error', { error: String(err) })
        res.redirect(`${config.app.frontendUrl}?error=provider_unavailable`)
    }
})

router.get('/callback', async (req: Request, res: Response) => {
    const cookies = req.cookies as Record<string, string>
    const pendingCookie = cookies['oidc_pending']

    if (!pendingCookie) {
        res.redirect(`${config.app.frontendUrl}?error=missing_state`)
        return
    }

    let pending: { state: string; codeVerifier: string }
    try {
        pending = jwt.verify(pendingCookie, config.jwt.secret) as { state: string; codeVerifier: string }
    } catch {
        res.clearCookie('oidc_pending')
        res.redirect(`${config.app.frontendUrl}?error=invalid_state`)
        return
    }

    res.clearCookie('oidc_pending', { httpOnly: true, sameSite: 'lax' })

    try {
        const client = await getKeycloakClient()
        const params = client.callbackParams(req as unknown as IncomingMessage)
        const tokenSet = await client.callback(REDIRECT_URI(), params, {
            state: pending.state,
            code_verifier: pending.codeVerifier
        })

        const claims = tokenSet.claims()
        const email = claims.email
        if (!email) throw new Error('No email in ID token claims')

        const emailVerified = (claims['email_verified'] as boolean | undefined) ?? false

        const existing = await db.select().from(userTable).where(eq(userTable.email, email))
        let user = existing[0]

        if (!user) {
            const [inserted] = await db.insert(userTable).values({
                firstName:     (claims['given_name'] as string | undefined) ?? 'User',
                lastName:      (claims['family_name'] as string | undefined) ?? null,
                email,
                emailVerified,
                keycloakId:    claims.sub,
                picture:       (claims['picture'] as string | undefined) ?? null
            }).returning()
            user = inserted!
        } else if (!user.keycloakId) {
            const [updated] = await db.update(userTable)
                .set({ keycloakId: claims.sub, emailVerified, picture: (claims['picture'] as string | undefined) ?? user.picture ?? null })
                .where(eq(userTable.id, user.id))
                .returning()
            user = updated!
        }

        const roles = (claims['realm_access'] as { roles?: string[] } | undefined)?.roles ?? []

        const sessionToken = jwt.sign(
            {
                id:            user.id,
                email:         user.email,
                firstName:     user.firstName,
                lastName:      user.lastName ?? null,
                picture:       user.picture ?? null,
                emailVerified: user.emailVerified,
                roles
            },
            config.jwt.secret,
            { expiresIn: config.jwt.expiresIn }
        )

        res.cookie('token', sessionToken, {
            httpOnly: true,
            secure:   config.app.nodeEnv === 'production',
            sameSite: 'lax',
            maxAge:   8 * 60 * 60 * 1000
        })

        res.redirect(config.app.frontendUrl)
    } catch (err) {
        logger.error('OIDC callback error', { error: String(err) })
        res.redirect(`${config.app.frontendUrl}?error=auth_failed`)
    }
})

router.get('/logout', async (_req: Request, res: Response) => {
    res.clearCookie('token', { httpOnly: true, sameSite: 'lax' })
    try {
        const client = await getKeycloakClient()
        res.redirect(client.endSessionUrl({ post_logout_redirect_uri: config.app.frontendUrl }))
    } catch {
        res.redirect(config.app.frontendUrl)
    }
})

router.get('/register', async (_req: Request, res: Response) => {
    try {
        const client = await getKeycloakClient()
        const state = generators.state()
        const codeVerifier = generators.codeVerifier()
        const codeChallenge = generators.codeChallenge(codeVerifier)

        const pending = jwt.sign({ state, codeVerifier }, config.jwt.secret, { expiresIn: '10m' })
        res.cookie('oidc_pending', pending, {
            httpOnly: true,
            secure: config.app.nodeEnv === 'production',
            sameSite: 'lax',
            maxAge: 10 * 60 * 1000
        })

        const authUrl = new URL(client.authorizationUrl({
            scope: 'openid email profile',
            state,
            code_challenge: codeChallenge,
            code_challenge_method: 'S256'
        }))
        authUrl.pathname = authUrl.pathname.replace('/auth', '/registrations')
        res.redirect(authUrl.toString())
    } catch (err) {
        logger.error('Register init error', { error: String(err) })
        res.redirect(`${config.app.frontendUrl}?error=provider_unavailable`)
    }
})

router.get('/me', requireAuth, (req: AuthRequest, res: Response) => {
    res.json(req.user)
})

export default router
