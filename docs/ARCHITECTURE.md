# SentinelBoard Architecture

SentinelBoard is an intelligence monitoring dashboard built around a collector-worker architecture.

## High-Level Flow

```txt
User
 ->
Next.js Dashboard
 ->
FastAPI Backend
 ->
PostgreSQL Database
 ->
Python Worker
 ->
RSS Sources / Mock Collector
 ->
Redis Pub/Sub
 ->
FastAPI WebSocket
 ->
Live Dashboard Updates

# Services

# Frontend 

The frontend is built with Next.js, TypeScript, and Tailwind CSS.

Features:
- User registration and login
- Dashboard UI
- Watchlist management
- RSS Source Management
- Event filtering
- Authenticated WebSocket connection
- Live event reading, rendering.

Communicates with the backend through HTTP requests and WebSockets

# Backend

The backend is built with FastAPI.

Features:
- REST API
- JWT authentication
- User management
- Watchlist routes
- RSS source routes
- Event routes
- WebSocket endpoint
- Database schema upgrades

# Worker

THE Worker is a Python background service, he works really hard for you.

Features:
- Loads user watchlists
- Loads enabled RSS sources
- Parses RSS feeds
- Matches feed entries against watchlist terms
- Prevents duplicate events
- Scores and classifies events
- Inserts events into PostgreSQL
- Publishes events live through Redis Pub/Sub

THE Worker currently supports RSS collectors and Mock collector for development purposes.

# Postgre SQL

Stores:
- Users
- Watchlist terms
- RSS feed sources
- Events
- Event intelligence metadata

Each user gets their own private watchlists, sources, and events.

# Redis

Redis is used here for Pub/Sub messaging between THE worker and backend WebSocket layer. 

THE worker doesn't directly publish the event, instead it publishes events into Redis. 

Redis then communicates with backend that forwards events to the correct user through WebSockets with the following format:
```sentinelboard:events:user:{user_id}```

# Authentication

User submits login/register form
->
FastAPI verifies credentials
->
Backend returns to JWT
->
Frontend stores JWT in localStorage
->
Frontend uses JWT for API requests
-> 
Frontend opens WebSockket with token query parameter

WebSocket URL example:
```ws://localhost:8000/ws/events?tokken=(JWT)```

# Event Collection

RSS feed source
->
Worker fetches RSS entries
->
Worker checks entries against user's watchlist terms
->
A match is found
->
Worker checks if event already exists to prevent duplicates
->
Worker scores and classifies event
->
Worker saves event to PostgreSQL
->
Worker publishes event to Redis
->
Backend WebSocket receives Redis message
->
Dashboard updates live

# Event Scoring
Each event receives styled metadata.

# Severity
Severity has a range of 1 to 5:
1 = Info
2 = Low
3 = Medium
4 = High
5 = critical

# Category
Supports 5 categories:
Security
Aviation
Politics
Economy
General

# Confidence
Confidence is a percentage score.

It increases when:
- The watchlist term is in the title
- The watchlist term is in the summary
- Sensitive keywords are detected
- Urgency keywords are detected
- Monitoring keywords are detected

# Rationale
The rationale explains why the event received its score.

Example:
```Watchlist term appeared in the title. Security-sensitive keyword detected.```

# WebSocket flow

Browser opens authenticated WebSocket
->
Backend validates JWT
->
Backend identifies user ID
->
Backend subscribes to Redis channel for that specific user
->
Workr publishes event to that channel
->
Backend forwards the message
->
Dashboard insets a new event

# Data Ownership

Data is user-specific.

A user can only access:
- Their own watchlist terms
- Their own RSS source
- Their own events
- Their own WebSocket event stream

This is enforced by protected API routes and user-specific Redis channels.

# Docker Services

SentinelBoard runs through Docker Compose

Services:
postgres
redis
backend
worker
frontend

The normal startup command is:
```docker compose up --build```
