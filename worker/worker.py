import os
import time
import json
import random
from datetime import datetime, timezone

import redis
import feedparser
from sqlalchemy import create_engine, text
from sqlalchemy.orm import sessionmaker


DATABASE_URL = os.getenv(
    "DATABASE_URL",
    "postgresql+psycopg2://sentinel:sentinelpass@localhost:5432/sentinelboard"
)

REDIS_URL = os.getenv("REDIS_URL", "redis://localhost:6379/0")

engine = create_engine(DATABASE_URL)
SessionLocal = sessionmaker(bind=engine)

redis_client = redis.from_url(
    REDIS_URL,
    decode_responses=True
)


MOCK_SOURCES = [
    "Mock Signal Scanner",
    "Mock Public Feed",
    "Mock Manual Collector"
]


MOCK_TITLES = [
    "New activity detected around {term}",
    "Possible relevant update involving {term}",
    "{term} mentioned in public source",
    "Fresh event matched watchlist term: {term}",
    "Monitoring alert generated for {term}",
    "Watchlist hit detected for {term}",
    "Security alert detected involving {term}",
    "Critical report mentions {term}"
]


SECURITY_WORDS = [
    "attack",
    "breach",
    "hack",
    "explosion",
    "missile",
    "strike",
    "threat",
    "malware",
    "cyber",
    "emergency",
]

AVIATION_WORDS = [
    "airport",
    "aircraft",
    "flight",
    "airline",
    "runway",
    "aviation",
    "pilot",
    "airspace",
    "notam",
]

POLITICAL_WORDS = [
    "minister",
    "president",
    "election",
    "government",
    "sanction",
    "parliament",
    "diplomatic",
]

ECONOMIC_WORDS = [
    "market",
    "stock",
    "oil",
    "gas",
    "trade",
    "inflation",
    "economy",
    "price",
]


def classify_event(text_value: str):
    lowered = text_value.lower()

    category_scores = {
        "security": sum(1 for word in SECURITY_WORDS if word in lowered),
        "aviation": sum(1 for word in AVIATION_WORDS if word in lowered),
        "politics": sum(1 for word in POLITICAL_WORDS if word in lowered),
        "economy": sum(1 for word in ECONOMIC_WORDS if word in lowered),
    }

    best_category = max(category_scores, key=category_scores.get)

    if category_scores[best_category] == 0:
        return "general"

    return best_category


def score_event(title: str, summary: str, matched_term: str):
    combined = f"{title} {summary}".lower()
    title_lowered = title.lower()
    matched_lowered = matched_term.lower()

    score = 1
    confidence = 50
    reasons = []

    if matched_lowered in title_lowered:
        confidence += 25
        score += 1
        reasons.append("Watchlist term appeared in the title.")

    if matched_lowered in combined:
        confidence += 10
        reasons.append("Watchlist term appeared in the event text.")

    if any(word in combined for word in SECURITY_WORDS):
        score += 2
        confidence += 10
        reasons.append("Security-sensitive keyword detected.")

    if any(word in combined for word in ["urgent", "critical", "breaking", "emergency"]):
        score += 2
        confidence += 10
        reasons.append("Urgency keyword detected.")

    if any(word in combined for word in ["alert", "warning", "detected", "report"]):
        score += 1
        confidence += 5
        reasons.append("Monitoring keyword detected.")

    severity = min(score, 5)
    confidence = max(1, min(confidence, 99))

    if not reasons:
        reasons.append("Basic match against user watchlist term.")

    return {
        "severity": severity,
        "confidence": confidence,
        "category": classify_event(combined),
        "rationale": " ".join(reasons),
    }


def publish_event(user_id: int, event_payload: dict):
    event_channel = f"sentinelboard:events:user:{user_id}"
    subscribers = redis_client.publish(event_channel, json.dumps(event_payload))

    print(
        f"[worker] published event for user {user_id} "
        f"to {subscribers} subscriber(s)"
    )


def get_watchlist_terms(db):
    result = db.execute(text("""
        SELECT id, user_id, term, category
        FROM watchlist_terms
        WHERE user_id IS NOT NULL
        ORDER BY created_at DESC
    """))

    return result.fetchall()


def get_enabled_sources(db):
    result = db.execute(text("""
        SELECT id, user_id, name, url
        FROM feed_sources
        WHERE enabled = TRUE
        ORDER BY created_at DESC
    """))

    return result.fetchall()


def event_already_exists(db, user_id: int, url: str | None, title: str):
    if url:
        existing = db.execute(
            text("""
                SELECT id FROM events
                WHERE user_id = :user_id
                AND url = :url
                LIMIT 1
            """),
            {
                "user_id": user_id,
                "url": url,
            }
        ).fetchone()

        if existing:
            return True

    existing_title = db.execute(
        text("""
            SELECT id FROM events
            WHERE user_id = :user_id
            AND title = :title
            LIMIT 1
        """),
        {
            "user_id": user_id,
            "title": title,
        }
    ).fetchone()

    return existing_title is not None


def insert_event(
    db,
    user_id: int,
    title: str,
    source: str,
    url: str | None,
    matched_term: str,
    summary: str,
    raw_content: str,
):
    if event_already_exists(db, user_id, url, title):
        print(f"[worker] duplicate skipped: {title[:80]}")
        return

    intelligence = score_event(
        title=title,
        summary=summary,
        matched_term=matched_term,
    )

    created_at = datetime.now(timezone.utc)

    result = db.execute(
        text("""
            INSERT INTO events
            (
                user_id,
                title,
                source,
                url,
                matched_term,
                severity,
                category,
                confidence,
                rationale,
                summary,
                raw_content,
                created_at
            )
            VALUES
            (
                :user_id,
                :title,
                :source,
                :url,
                :matched_term,
                :severity,
                :category,
                :confidence,
                :rationale,
                :summary,
                :raw_content,
                :created_at
            )
            RETURNING
                id,
                title,
                source,
                url,
                matched_term,
                severity,
                category,
                confidence,
                rationale,
                summary,
                created_at
        """),
        {
            "user_id": user_id,
            "title": title,
            "source": source,
            "url": url,
            "matched_term": matched_term,
            "severity": intelligence["severity"],
            "category": intelligence["category"],
            "confidence": intelligence["confidence"],
            "rationale": intelligence["rationale"],
            "summary": summary,
            "raw_content": raw_content,
            "created_at": created_at,
        }
    )

    event = result.fetchone()
    db.commit()

    event_payload = {
        "type": "event.created",
        "event": {
            "id": event.id,
            "title": event.title,
            "source": event.source,
            "url": event.url,
            "matched_term": event.matched_term,
            "severity": event.severity,
            "category": event.category,
            "confidence": event.confidence,
            "rationale": event.rationale,
            "summary": event.summary,
            "created_at": event.created_at.isoformat(),
        }
    }

    print(
        f"[worker] inserted scored event for user {user_id}: "
        f"{title[:80]} | severity={event.severity} confidence={event.confidence}"
    )

    publish_event(user_id, event_payload)


def collect_from_rss(db, source, user_terms):
    print(f"[rss] checking source: {source.name}")

    feed = feedparser.parse(source.url)

    if feed.bozo:
        print(f"[rss] warning: feed may be invalid: {source.url}")

    entries = feed.entries[:15]

    if not entries:
        print(f"[rss] no entries found for source: {source.name}")
        return

    terms_for_user = [
        term for term in user_terms
        if term.user_id == source.user_id
    ]

    if not terms_for_user:
        print(f"[rss] no watchlist terms for user {source.user_id}")
        return

    for entry in entries:
        title = getattr(entry, "title", "Untitled RSS Entry")
        link = getattr(entry, "link", None)
        summary = getattr(entry, "summary", "")

        searchable = f"{title} {summary}".lower()

        for watch_term in terms_for_user:
            term = watch_term.term.strip()

            if not term:
                continue

            if term.lower() in searchable:
                insert_event(
                    db=db,
                    user_id=source.user_id,
                    title=title,
                    source=f"RSS: {source.name}",
                    url=link,
                    matched_term=term,
                    summary=summary[:500] if summary else "Matched RSS entry",
                    raw_content=json.dumps(
                        {
                            "title": title,
                            "link": link,
                            "summary": summary,
                        },
                        ensure_ascii=False,
                    ),
                )


def insert_mock_event(db, user_id: int, term: str):
    title = random.choice(MOCK_TITLES).format(term=term)
    source = random.choice(MOCK_SOURCES)

    summary = (
        f"Mock collector generated an event for watchlist term '{term}'. "
        f"This remains enabled for development testing."
    )

    insert_event(
        db=db,
        user_id=user_id,
        title=title,
        source=source,
        url=None,
        matched_term=term,
        summary=summary,
        raw_content=title,
    )


def run_mock_collector(db, terms):
    if not terms:
        print("[mock] no watchlist terms yet")
        return

    selected = terms[0]

    insert_mock_event(
        db=db,
        user_id=selected.user_id,
        term=selected.term,
    )


def main():
    print("[worker] SentinelBoard worker started")
    print("[worker] RSS collector enabled")
    print("[worker] intelligence scoring enabled")

    while True:
        db = SessionLocal()

        try:
            terms = get_watchlist_terms(db)
            sources = get_enabled_sources(db)

            if sources:
                for source in sources:
                    collect_from_rss(db, source, terms)
            else:
                print("[rss] no RSS sources configured yet")

            run_mock_collector(db, terms)

        except Exception as error:
            print(f"[worker] error: {error}")

        finally:
            db.close()

        time.sleep(30)


if __name__ == "__main__":
    main()