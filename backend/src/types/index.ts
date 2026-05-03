import type { Request } from 'express'

export interface UserPayload {
    id:            string
    email:         string
    firstName:     string
    lastName?:     string | null
    picture?:      string | null
    emailVerified: boolean
    roles:         string[]
}

export interface AuthRequest extends Request {
    user?: UserPayload
}
