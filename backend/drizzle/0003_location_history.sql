CREATE TABLE IF NOT EXISTS "location_history" (
    "id"        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    "user_id"   TEXT NOT NULL,
    "username"  TEXT NOT NULL,
    "lat"       DOUBLE PRECISION NOT NULL,
    "lng"       DOUBLE PRECISION NOT NULL,
    "timestamp" TIMESTAMP DEFAULT NOW() NOT NULL
);
