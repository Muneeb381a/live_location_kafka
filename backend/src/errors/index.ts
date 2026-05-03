export class AppError extends Error {
    constructor(
        public readonly statusCode: number,
        message: string,
        public readonly code?: string
    ) {
        super(message)
        this.name = this.constructor.name
        Error.captureStackTrace(this, this.constructor)
    }
}

export class BadRequestError extends AppError {
    constructor(message = 'Bad request', code = 'BAD_REQUEST') {
        super(400, message, code)
    }
}

export class UnauthorizedError extends AppError {
    constructor(message = 'Unauthorized') {
        super(401, message, 'UNAUTHORIZED')
    }
}

export class ForbiddenError extends AppError {
    constructor(message = 'Forbidden') {
        super(403, message, 'FORBIDDEN')
    }
}

export class NotFoundError extends AppError {
    constructor(message = 'Not found') {
        super(404, message, 'NOT_FOUND')
    }
}

export class TooManyRequestsError extends AppError {
    constructor(public readonly retryAfter: number) {
        super(429, 'Too many requests', 'RATE_LIMITED')
    }
}

export class InternalError extends AppError {
    constructor(message = 'Internal server error') {
        super(500, message, 'INTERNAL_ERROR')
    }
}
