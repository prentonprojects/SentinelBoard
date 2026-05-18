# SentinelBoard

SentinelBoard is a real-time intelligence monitoring dashboard.

It lets users create private watchlists, add public RSS sources, collect matching events, score them, and stream live updates through WebSockets. All locally hosted!

# Features

- Full Dockerized architecture
- FastAPI backend
- Next.js and TypeScript frontend
- PostgreSQL database
- Redis Pub/Sub
- Python background worker
- User registration and login
- JWT authentication
- Private user watchlists
- Private RSS source management
- Real RSS feed collection
- Mock collector for development testing
- Duplicate event prevention
- Authenticated WebSocket event stream
- Severity scoring
- Category classification
- Confidence scoring
- Event rationale generation
- Search and filtering dashboard

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | Next.js, TypeScript, Tailwind CSS |
| Backend | FastAPI, Python |
| Database | PostgreSQL |
| Realtime | WebSockets, Redis Pub/Sub |
| Worker | Python, Feedparser |
| Auth | JWT, Passlib/Bcrypt |
| Dev | Docker Compose | 

## Architecture

```txt
RSS Sources / Mock Collector
          ↓
Python Worker
          ↓
PostgreSQL ← FastAPI Backend ← Next.js Dashboard
          ↓              ↓
       Redis Pub/Sub → WebSocket Stream
                          ↓
                   Live Dashboard

More details are available in:
```docs/ARCHITECTURE.md```

## Screenshots

### Login

![Login](screenshots/login.png)

### Dashboard

![Dashboard](screenshots/dashboard.png)
