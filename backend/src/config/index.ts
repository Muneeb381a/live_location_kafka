import 'dotenv/config'

const required = [
    'DATABASE_URL', 'JWT_SECRET',
    'KEYCLOAK_URL', 'KEYCLOAK_REALM', 'KEYCLOAK_CLIENT_ID', 'KEYCLOAK_CLIENT_SECRET',
    'FRONTEND_URL', 'BACKEND_URL'
] as const

for (const key of required) {
    if (!process.env[key]) throw new Error(`Missing required env var: ${key}`)
}

export const config = {
    database: { url: process.env.DATABASE_URL! },
    jwt: {
        secret:    process.env.JWT_SECRET!,
        expiresIn: '8h' as const
    },
    keycloak: {
        url:          process.env.KEYCLOAK_URL!,
        realm:        process.env.KEYCLOAK_REALM!,
        clientId:     process.env.KEYCLOAK_CLIENT_ID!,
        clientSecret: process.env.KEYCLOAK_CLIENT_SECRET!
    },
    kafka: {
        brokers:          (process.env.KAFKA_BROKERS ?? 'localhost:9092').split(','),
        clientId:         process.env.KAFKA_CLIENT_ID ?? 'live-location',
        groupIdBroadcast: 'location-broadcast',
        groupIdStore:     'location-store',
        topic:            'location-updates'
    },
    app: {
        frontendUrl:      process.env.FRONTEND_URL!,
        backendUrl:       process.env.BACKEND_URL!,
        port:             parseInt(process.env.PORT ?? '8080', 10),
        nodeEnv:          process.env.NODE_ENV ?? 'development',
        locationInterval: parseInt(process.env.LOCATION_INTERVAL ?? '3000', 10)
    }
}
