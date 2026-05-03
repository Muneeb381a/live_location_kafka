# Live Location Tracker

Real-time location sharing system built with Socket.IO, Kafka, PostgreSQL, and Leaflet maps.

---

## Architecture

```
Browser
  │
  ├─ GET /auth/me  →  Backend (Express)
  ├─ WebSocket     →  Socket.IO
  │                     │
  │   send-location     │
  │  ────────────────►  │
  │                     ├─ Validates user (JWT cookie)
  │                     ├─ Throttle (1 req/s per user)
  │                     └─ Publishes to Kafka ──────────────────►  Kafka
  │                                                                  topic: location-updates
  │                                                                     │
  │                                                     Consumer 1 ◄───┤  broadcasts receive-location to all sockets
  │   receive-location                                  Consumer 2 ◄───┘  writes to PostgreSQL (location_history)
  │  ◄────────────────
  └─ Updates Leaflet marker
```

---

## Socket Flow

| Event            | Direction        | Payload                                    |
|------------------|------------------|--------------------------------------------|
| `send-location`  | Client → Server  | `{ lat: number, lng: number }`             |
| `receive-location`| Server → Client | `{ userId, username, lat, lng, timestamp }`|
| `user:left`      | Server → Client  | `{ userId: string }`                       |
| `users:count`    | Server → Client  | `{ count: number }`                        |

Authentication is enforced at the Socket.IO middleware level — unauthenticated connections are rejected before any event is processed.

---

## Kafka Flow

```
Socket event (send-location)
  │
  └─ producer.send()  →  topic: location-updates
                                │
                    ┌───────────┴───────────┐
              Consumer 1               Consumer 2
         (location-broadcast)       (location-store)
              │                          │
        io.emit('receive-location')   INSERT INTO location_history
        to all connected sockets      (falls back to in-memory on DB error)
```

---

## Auth Flow

```
Browser → GET /auth/login
  → Keycloak redirect (PKCE + state in httpOnly cookie)
Keycloak → GET /auth/callback
  → Upsert user in PostgreSQL
  → Issue JWT in httpOnly cookie (8h)
  → Redirect to frontend

Socket.IO handshake
  → Middleware reads JWT from cookie
  → Attaches user to socket.data.user
  → Rejects if no token or email not verified
```

---

## Project Structure

```
backend/
  src/
    auth/           keycloak.ts            OIDC client (openid-client)
    config/         index.ts               Env var validation + config object
    controllers/    locationController.ts  HTTP handlers
    db/             client.ts, schema.ts   Drizzle ORM + PostgreSQL
    errors/         index.ts               Typed error classes
    kafka/
      index.ts                             Kafka singleton
      producer.ts                          Location publisher
      consumers/
        broadcast.ts                       Consumer 1: emit to sockets
        store.ts                           Consumer 2: persist to DB
    middlewares/    auth.ts, errorHandler, requestLogger
    routes/         auth.ts, location.ts
    services/       locationService.ts     Location history query
    sockets/        index.ts               Socket.IO server + auth middleware
    types/          index.ts               Shared TypeScript interfaces
    utils/          logger.ts
    app.ts                                 Express factory
    server.ts                              Entry point

frontend/
  index.html        Leaflet map + auth-gated overlay
  map.js            Marker management (add / update / purge stale)
  socket.js         Auth check, Socket.IO connection, geolocation sending
  styles.css        Dark-mode UI
```

---

## Setup

### 1. Clone & install

```bash
cd backend
npm install
```

### 2. Configure environment

```bash
cp .env.example backend/.env
# edit backend/.env with your values
```

### 3. Run Kafka (Docker)

```bash
docker compose up -d
```

Or manually:

```bash
# Start Zookeeper
bin/zookeeper-server-start.sh config/zookeeper.properties

# Start Kafka broker
bin/kafka-server-start.sh config/server.properties

# Create topic
bin/kafka-topics.sh --create \
  --topic location-updates \
  --bootstrap-server localhost:9092 \
  --partitions 3 \
  --replication-factor 1
```

### 4. Run database migration

```bash
# Apply the location_history table
psql "$DATABASE_URL" -f backend/drizzle/0003_location_history.sql
# Or use drizzle-kit:
cd backend && npm run migrate
```

### 5. Start backend

```bash
cd backend
npm run dev        # development (tsc-watch)
# or
npm run build && npm start
```

### 6. Serve frontend

```bash
# Any static server, e.g.:
npx serve frontend -p 5500
# then open http://localhost:5500/frontend
```

---

## Environment Variables

| Variable              | Required | Default         | Description                         |
|-----------------------|----------|-----------------|-------------------------------------|
| `DATABASE_URL`        | yes      | —               | PostgreSQL connection string        |
| `JWT_SECRET`          | yes      | —               | Secret for signing session JWTs     |
| `KEYCLOAK_URL`        | yes      | —               | Keycloak base URL                   |
| `KEYCLOAK_REALM`      | yes      | —               | Keycloak realm name                 |
| `KEYCLOAK_CLIENT_ID`  | yes      | —               | Keycloak client ID                  |
| `KEYCLOAK_CLIENT_SECRET` | yes   | —               | Keycloak client secret              |
| `FRONTEND_URL`        | yes      | —               | Frontend origin (for CORS + redirect)|
| `BACKEND_URL`         | yes      | —               | Backend public URL (for OIDC callback)|
| `PORT`                | no       | `8080`          | HTTP server port                    |
| `KAFKA_BROKERS`       | no       | `localhost:9092`| Comma-separated Kafka broker list   |
| `KAFKA_CLIENT_ID`     | no       | `live-location` | Kafka client identifier             |
| `LOCATION_INTERVAL`   | no       | `3000`          | ms between location updates         |
| `NODE_ENV`            | no       | `development`   | `development` or `production`       |

---

## Docker Compose (Kafka + Zookeeper)

```yaml
# docker-compose.yml
version: '3.8'
services:
  zookeeper:
    image: confluentinc/cp-zookeeper:7.5.0
    environment:
      ZOOKEEPER_CLIENT_PORT: 2181
    ports:
      - "2181:2181"

  kafka:
    image: confluentinc/cp-kafka:7.5.0
    depends_on: [zookeeper]
    ports:
      - "9092:9092"
    environment:
      KAFKA_BROKER_ID: 1
      KAFKA_ZOOKEEPER_CONNECT: zookeeper:2181
      KAFKA_ADVERTISED_LISTENERS: PLAINTEXT://localhost:9092
      KAFKA_OFFSETS_TOPIC_REPLICATION_FACTOR: 1
      KAFKA_AUTO_CREATE_TOPICS_ENABLE: "true"
```

```bash
docker compose up -d
```

---

## Demo

1. Start Kafka, PostgreSQL, Keycloak, backend, and frontend.
2. Open `http://localhost:5500/frontend` in two different browser profiles.
3. Sign in as two different users.
4. Enable **Share my location** on both — each user appears as a green dot on the other's map.
5. Move around or simulate movement — markers update in real time.
6. Close a tab — the marker disappears from the other browser within 30 seconds.
7. Check location history: `GET /api/locations/history` (requires auth cookie).

---

## API

| Method | Path                        | Auth | Description               |
|--------|-----------------------------|------|---------------------------|
| GET    | `/auth/login`               | —    | Initiate OIDC login        |
| GET    | `/auth/callback`            | —    | OIDC callback              |
| GET    | `/auth/logout`              | —    | Clear session + Keycloak logout |
| GET    | `/auth/register`            | —    | Initiate OIDC registration |
| GET    | `/auth/me`                  | JWT  | Current user payload       |
| GET    | `/api/locations/history`    | JWT  | Last N location records    |
| GET    | `/api/health`               | —    | `{ ok: true }`             |
