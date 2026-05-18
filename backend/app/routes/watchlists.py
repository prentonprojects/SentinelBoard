from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from ..database import get_db
from ..models import WatchlistTerm, User
from ..schemas import WatchlistCreate, WatchlistResponse
from ..auth import get_current_user


router = APIRouter()


@router.get("/", response_model=list[WatchlistResponse])
def get_watchlist_terms(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return (
        db.query(WatchlistTerm)
        .filter(WatchlistTerm.user_id == current_user.id)
        .order_by(WatchlistTerm.created_at.desc())
        .all()
    )


@router.post("/", response_model=WatchlistResponse)
def create_watchlist_term(
    payload: WatchlistCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    term = WatchlistTerm(
        user_id=current_user.id,
        term=payload.term,
        category=payload.category,
    )

    db.add(term)
    db.commit()
    db.refresh(term)

    return term