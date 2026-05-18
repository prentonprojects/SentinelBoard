from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import FeedSource, User
from ..schemas import FeedSourceCreate, FeedSourceResponse
from ..auth import get_current_user


router = APIRouter()


@router.get("/", response_model=list[FeedSourceResponse])
def get_sources(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return (
        db.query(FeedSource)
        .filter(FeedSource.user_id == current_user.id)
        .order_by(FeedSource.created_at.desc())
        .all()
    )


@router.post("/", response_model=FeedSourceResponse)
def create_source(
    payload: FeedSourceCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    name = payload.name.strip()
    url = payload.url.strip()

    if len(name) < 2:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Source name must be at least 2 characters",
        )

    if not url.startswith("http://") and not url.startswith("https://"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Source URL must start with http:// or https://",
        )

    source = FeedSource(
        user_id=current_user.id,
        name=name,
        url=url,
        enabled=payload.enabled,
    )

    db.add(source)
    db.commit()
    db.refresh(source)

    return source


@router.delete("/{source_id}")
def delete_source(
    source_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    source = (
        db.query(FeedSource)
        .filter(FeedSource.id == source_id)
        .filter(FeedSource.user_id == current_user.id)
        .first()
    )

    if not source:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Source not found",
        )

    db.delete(source)
    db.commit()

    return {
        "status": "deleted",
        "id": source_id,
    }