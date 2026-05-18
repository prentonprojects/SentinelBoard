import os
import asyncio

from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from redis.asyncio import Redis
from sqlalchemy.orm import Session

from .auth import decode_access_token
from .database import SessionLocal
from .models import User


router = APIRouter()

REDIS_URL = os.getenv("REDIS_URL", "redis://localhost:6379/0")


def get_user_data_from_token(token: str):
    payload = decode_access_token(token)

    if not payload:
        print("[websocket] rejected: invalid token")
        return None

    user_id = payload.get("sub")

    if not user_id:
        print("[websocket] rejected: token missing sub")
        return None

    db: Session = SessionLocal()

    try:
        user = db.query(User).filter(User.id == int(user_id)).first()

        if not user:
            print(f"[websocket] rejected: no user found for id={user_id}")
            return None

        return {
            "id": user.id,
            "username": user.username,
        }

    finally:
        db.close()


@router.websocket("/events")
async def events_websocket(websocket: WebSocket):
    token = websocket.query_params.get("token")

    if not token:
        print("[websocket] rejected: missing token")
        await websocket.close(code=1008)
        return

    user = get_user_data_from_token(token)

    if not user:
        await websocket.close(code=1008)
        return

    await websocket.accept()

    user_id = user["id"]
    username = user["username"]

    print(f"[websocket] accepted user: {username} / id={user_id}")

    redis_client = Redis.from_url(
        REDIS_URL,
        decode_responses=True
    )

    pubsub = redis_client.pubsub()
    event_channel = f"sentinelboard:events:user:{user_id}"

    try:
        await pubsub.subscribe(event_channel)

        print(f"[websocket] subscribed to Redis channel: {event_channel}")

        await websocket.send_json({
            "type": "connected",
            "message": f"Connected to stream for user {user_id}"
        })

        while True:
            message = await pubsub.get_message(
                ignore_subscribe_messages=True,
                timeout=1.0
            )

            if message and message.get("type") == "message":
                print(f"[websocket] forwarding event to user {user_id}")
                await websocket.send_text(message["data"])

            await asyncio.sleep(0.1)

    except WebSocketDisconnect:
        print(f"[websocket] disconnected user: {username} / id={user_id}")

    except Exception as error:
        print(f"[websocket] error for user {user_id}: {error}")

    finally:
        try:
            await pubsub.unsubscribe(event_channel)
            await pubsub.aclose()
            await redis_client.aclose()
        except Exception:
            pass