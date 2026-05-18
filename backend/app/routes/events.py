from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import Event, User
from ..schemas import EventResponse
from ..auth import get_current_user

router = APIRouter()


@router.get("/", response_model=list[EventResponse])
def get_events(
    limit: int = Query(default=50, ge=1, le=200),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return (
        db.query(Event)
        .order_by(Event.user_id == current_user.id)
        .order_by(Event.created_at.desc())
        .limit(limit)
        .all()
    )


@router.get("/search", response_model=list[EventResponse])
def search_events(
    q: str,
    limit: int = Query(default=50, ge=1, le=200),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return (
        db.query(Event)
        .filter(Event.user_id == current_user.id)
        .filter(Event.title.ilike(f"%{q}%"))
        .order_by(Event.created_at.desc())
        .limit(limit)
        .all()
    )