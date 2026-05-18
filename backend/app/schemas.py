from datetime import datetime
from pydantic import BaseModel


class UserCreate(BaseModel):
    username: str
    password: str


class UserLogin(BaseModel):
    username: str
    password: str


class UserResponse(BaseModel):
    id: int
    username: str
    created_at: datetime

    class Config:
        from_attributes = True


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"


class WatchlistCreate(BaseModel):
    term: str
    category: str = "general"


class WatchlistResponse(BaseModel):
    id: int
    term: str
    category: str
    created_at: datetime

    class Config:
        from_attributes = True


class FeedSourceCreate(BaseModel):
    name: str
    url: str
    enabled: bool = True


class FeedSourceResponse(BaseModel):
    id: int
    name: str
    url: str
    enabled: bool
    created_at: datetime

    class Config:
        from_attributes = True


class EventResponse(BaseModel):
    id: int
    title: str
    source: str
    url: str | None
    matched_term: str | None
    severity: int
    category: str | None
    confidence: int | None
    rationale: str | None
    summary: str | None
    created_at: datetime

    class Config:
        from_attributes = True