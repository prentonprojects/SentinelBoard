from sqlalchemy import Column, Integer, String, Text, DateTime, ForeignKey, Boolean
from sqlalchemy.sql import func
from .database import Base


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    username = Column(String(64), unique=True, nullable=False)
    password_hash = Column(Text, nullable=False)
    created_at = Column(DateTime, server_default=func.now())


class WatchlistTerm(Base):
    __tablename__ = "watchlist_terms"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    term = Column(String(255), nullable=False)
    category = Column(String(100), default="general")
    created_at = Column(DateTime, server_default=func.now())


class FeedSource(Base):
    __tablename__ = "feed_sources"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    name = Column(String(255), nullable=False)
    url = Column(Text, nullable=False)
    enabled = Column(Boolean, default=True)
    created_at = Column(DateTime, server_default=func.now())


class Event(Base):
    __tablename__ = "events"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=True)
    title = Column(Text, nullable=False)
    source = Column(String(255), nullable=False)
    url = Column(Text)
    matched_term = Column(String(255))
    severity = Column(Integer, default=1)
    category = Column(String(100), default="general")
    confidence = Column(Integer, default=50)
    rationale = Column(Text)
    summary = Column(Text)
    raw_content = Column(Text)
    created_at = Column(DateTime, server_default=func.now())