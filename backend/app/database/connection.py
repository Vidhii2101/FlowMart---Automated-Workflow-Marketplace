import logging
import time

from sqlalchemy import create_engine, event, text
from sqlalchemy.exc import OperationalError
from sqlalchemy.orm import sessionmaker, declarative_base
from ..core.config import settings

# uvicorn's logger, so these messages show in the server console.
log = logging.getLogger("uvicorn.error")

DATABASE_URL = settings.database_url

# pool_pre_ping: a connection dropped while MySQL restarted is replaced
# instead of failing the next request.
engine = create_engine(DATABASE_URL, pool_pre_ping=True)


@event.listens_for(engine, "connect")
def _use_utc(dbapi_connection, _record):
    # Every timestamp the database fills in (CURRENT_TIMESTAMP, NOW(),
    # ON UPDATE) is UTC, matching the values the app writes itself.
    cursor = dbapi_connection.cursor()
    cursor.execute("SET time_zone = '+00:00'")
    cursor.close()


SessionLocal = sessionmaker(
    autocommit=False,
    autoflush=False,
    bind=engine
)

Base = declarative_base()


def get_db():
    db = SessionLocal()

    try:
        yield db
    finally:
        db.close()


class DatabaseUnavailable(Exception):
    """MySQL could not be reached at startup; the message says why."""


# MySQL error codes worth a specific hint.
_MYSQL_HINTS = {
    2003: "MySQL is not running or not reachable at this host/port. Start MySQL and check the host and port in DATABASE_URL.",
    2005: "The MySQL host name in DATABASE_URL could not be resolved.",
    1045: "MySQL refused the user name or password in DATABASE_URL.",
    1049: "The database named in DATABASE_URL does not exist. Create it, then run `python migrations/migrate.py`.",
}


def _describe(error: OperationalError) -> str:
    code = error.orig.args[0] if error.orig is not None and error.orig.args else None
    detail = error.orig.args[1] if error.orig is not None and len(error.orig.args) > 1 else str(error.orig)
    hint = _MYSQL_HINTS.get(code, "Check that MySQL is running and that DATABASE_URL is correct.")
    return f"{hint} (MySQL error {code}: {detail})"


def check_db_connection(attempts: int = 3, delay_seconds: float = 2.0) -> None:
    """Connect to MySQL and run SELECT 1, retrying a few times so a MySQL
    server that is still starting up gets a moment. Raises DatabaseUnavailable
    with a readable reason when every attempt fails."""
    target = engine.url.render_as_string(hide_password=True)
    log.info("Checking database connection to %s", target)
    for attempt in range(1, attempts + 1):
        try:
            with engine.connect() as conn:
                conn.execute(text("SELECT 1"))
            log.info("Database connection OK")
            return
        except OperationalError as error:
            reason = _describe(error)
            if attempt < attempts:
                log.warning("Database not reachable (attempt %d/%d): %s Retrying in %.0fs...",
                            attempt, attempts, reason, delay_seconds)
                time.sleep(delay_seconds)
            else:
                raise DatabaseUnavailable(f"Could not connect to the database at {target}. {reason}") from None
