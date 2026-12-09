"""Run the SQL migration files in this folder, one by one, in order.

Usage (from the backend/ folder):
    python migrations/migrate.py              # run every migration that hasn't run yet
    python migrations/migrate.py status       # list migrations and whether they have run
    python migrations/migrate.py rollback     # undo the last migration
    python migrations/migrate.py rollback 2   # undo the last 2 migrations

Each migration file is named NNNN_description.sql and has two sections:
    -- migrate:up      SQL that applies the change
    -- migrate:down    SQL that undoes it

Migrations that have run are recorded in the `schema_migrations` table, so
each file runs only once. The database is read from DATABASE_URL in .env.
"""

import re
import sys
from pathlib import Path

from sqlalchemy import create_engine, text

MIGRATIONS_DIR = Path(__file__).resolve().parent
BACKEND_DIR = MIGRATIONS_DIR.parent
sys.path.insert(0, str(BACKEND_DIR))

from app.core.config import settings  # noqa: E402

FILE_PATTERN = re.compile(r"^\d{4}_.+\.sql$")
TABLE = "schema_migrations"


def migration_files() -> list[Path]:
    return sorted(f for f in MIGRATIONS_DIR.iterdir() if FILE_PATTERN.match(f.name))


def parse(path: Path) -> tuple[list[str], list[str]]:
    """Return the (up, down) SQL statements of a migration file."""
    sections = {"up": [], "down": []}
    current = None
    for line in path.read_text().splitlines():
        marker = line.strip().lower()
        if marker == "-- migrate:up":
            current = "up"
        elif marker == "-- migrate:down":
            current = "down"
        elif current and not line.strip().startswith("--"):
            sections[current].append(line)

    def statements(lines: list[str]) -> list[str]:
        return [s.strip() for s in "\n".join(lines).split(";") if s.strip()]

    if current is None:
        raise ValueError(f"{path.name} has no '-- migrate:up' section")
    return statements(sections["up"]), statements(sections["down"])


def ensure_table(conn) -> None:
    conn.execute(text(
        f"CREATE TABLE IF NOT EXISTS {TABLE} ("
        " name VARCHAR(255) NOT NULL PRIMARY KEY,"
        " applied_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP)"
    ))


def applied(conn) -> list[str]:
    return [row[0] for row in conn.execute(text(f"SELECT name FROM {TABLE} ORDER BY name"))]


def run_statements(conn, statements: list[str]) -> None:
    for statement in statements:
        conn.exec_driver_sql(statement)


def migrate(engine) -> None:
    with engine.begin() as conn:
        ensure_table(conn)
        done = set(applied(conn))

    pending = [f for f in migration_files() if f.name not in done]
    if not pending:
        print("Nothing to migrate: the database is up to date.")
        return

    for path in pending:
        up, _ = parse(path)
        print(f"Migrating: {path.name}")
        with engine.begin() as conn:
            run_statements(conn, up)
            conn.execute(text(f"INSERT INTO {TABLE} (name) VALUES (:name)"), {"name": path.name})
        print(f"Migrated:  {path.name}")
    print(f"Done. Ran {len(pending)} migration(s).")


def rollback(engine, steps: int) -> None:
    with engine.begin() as conn:
        ensure_table(conn)
        done = applied(conn)

    to_undo = list(reversed(done))[:steps]
    if not to_undo:
        print("Nothing to roll back.")
        return

    for name in to_undo:
        path = MIGRATIONS_DIR / name
        if not path.exists():
            print(f"Cannot roll back {name}: the file no longer exists.")
            sys.exit(1)
        _, down = parse(path)
        print(f"Rolling back: {name}")
        with engine.begin() as conn:
            run_statements(conn, down)
            conn.execute(text(f"DELETE FROM {TABLE} WHERE name = :name"), {"name": name})
        print(f"Rolled back:  {name}")


def status(engine) -> None:
    with engine.begin() as conn:
        ensure_table(conn)
        done = set(applied(conn))

    files = migration_files()
    if not files:
        print("No migration files found.")
    for path in files:
        state = "Ran    " if path.name in done else "Pending"
        print(f"[{state}] {path.name}")


def main() -> None:
    command = sys.argv[1] if len(sys.argv) > 1 else "up"
    engine = create_engine(settings.database_url)
    try:
        if command in ("up", "run", "migrate"):
            migrate(engine)
        elif command == "rollback":
            steps = int(sys.argv[2]) if len(sys.argv) > 2 else 1
            rollback(engine, steps)
        elif command == "status":
            status(engine)
        else:
            print(__doc__)
            sys.exit(1)
    except Exception as exc:  # show a short error instead of a long traceback
        print(f"Migration failed: {exc}")
        sys.exit(1)


if __name__ == "__main__":
    main()
