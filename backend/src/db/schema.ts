import { uuid, pgTable, varchar, text, boolean, timestamp, doublePrecision } from 'drizzle-orm/pg-core'

export const userTable = pgTable('user', {
    id:            uuid('id').primaryKey().defaultRandom(),
    firstName:     varchar('first_name', { length: 45 }).notNull(),
    lastName:      varchar('last_name',  { length: 45 }),
    email:         varchar('email',      { length: 322 }).notNull().unique(),
    emailVerified: boolean('email_verified').default(false).notNull(),
    keycloakId:    varchar('keycloak_id', { length: 255 }).unique(),
    picture:       text('picture'),
    password:      varchar('password', { length: 66 }),
    salt:          text('salt'),
    createdAt:     timestamp('created_at').defaultNow().notNull(),
    updatedAt:     timestamp('updated_at').$onUpdate(() => new Date())
})

export const locationHistoryTable = pgTable('location_history', {
    id:        uuid('id').primaryKey().defaultRandom(),
    userId:    text('user_id').notNull(),
    username:  text('username').notNull(),
    lat:       doublePrecision('lat').notNull(),
    lng:       doublePrecision('lng').notNull(),
    timestamp: timestamp('timestamp').defaultNow().notNull()
})
