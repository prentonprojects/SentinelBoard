from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text

from .database import Base, engine
from .routes import auth, events, watchlists, sources
from . import websocket


Base.metadata.create_all(bind=engine)


def upgrade_schema():
    with engine.begin() as connection:
        connection.execute(text("""
            DO $$
            BEGIN
                IF EXISTS (
                    SELECT 1
                    FROM information_schema.columns
                    WHERE table_name='users'
                    AND column_name='password_has'
                )
                AND NOT EXISTS (
                    SELECT 1
                    FROM information_schema.columns
                    WHERE table_name='users'
                    AND column_name='password_hash'
                )
                THEN
                    ALTER TABLE users RENAME COLUMN password_has TO password_hash;
                END IF;
            END $$;
        """))

        connection.execute(text("""
            CREATE TABLE IF NOT EXISTS feed_sources (
                id SERIAL PRIMARY KEY,
                user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                name VARCHAR(255) NOT NULL,
                url TEXT NOT NULL,
                enabled BOOLEAN DEFAULT TRUE,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            );
        """))

        connection.execute(text("""
            CREATE INDEX IF NOT EXISTS idx_feed_sources_user_id
            ON feed_sources(user_id);
        """))

        connection.execute(text("""
            ALTER TABLE events
            ADD COLUMN IF NOT EXISTS user_id INTEGER REFERENCES users(id) ON DELETE CASCADE;
        """))

        connection.execute(text("""
            DELETE FROM watchlist_terms
            WHERE user_id IS NULL;
        """))

        connection.execute(text("""
            DELETE FROM events
            WHERE user_id IS NULL;
        """))

        connection.execute(text("""
            ALTER TABLE watchlist_terms
            ALTER COLUMN user_id SET NOT NULL;
        """))

        connection.execute(text("""
            ALTER TABLE events
            ADD COLUMN IF NOT EXISTS category VARCHAR(100) DEFAULT 'general';
        """))

        connection.execute(text("""
            ALTER TABLE events
            ADD COLUMN IF NOT EXISTS confidence INTEGER DEFAULT 50;
        """))

        connection.execute(text("""
            ALTER TABLE events
            ADD COLUMN IF NOT EXISTS rationale TEXT;
        """))


upgrade_schema()


app = FastAPI(
    title="SentinelBoard API",
    description="Real-time intelligence monitoring backend",
    version="0.4.0"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router, prefix="/auth", tags=["Auth"])
app.include_router(events.router, prefix="/events", tags=["Events"])
app.include_router(watchlists.router, prefix="/watchlists", tags=["Watchlists"])
app.include_router(sources.router, prefix="/sources", tags=["Sources"])
app.include_router(websocket.router, prefix="/ws", tags=["WebSockets"])


@app.get("/")
def root():
    return {
        "name": "SentinelBoard",
        "status": "online",
        "version": "0.4.0"
    }


@app.get("/health")
def health():
    return {
        "status": "healthy"
    }