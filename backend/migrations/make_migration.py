"""Create a new, empty SQL migration file in this folder.

Usage (from the backend/ folder):
    python migrations/make_migration.py "add scheduled flows table"

This creates e.g. migrations/0003_add_scheduled_flows_table.sql with
"-- migrate:up" and "-- migrate:down" sections for you to fill in.
"""

import re
import sys
from pathlib import Path

MIGRATIONS_DIR = Path(__file__).resolve().parent
FILE_PATTERN = re.compile(r"^(\d{4})_.+\.sql$")

TEMPLATE = """-- {description}

-- migrate:up
-- Write the SQL that applies this change. End each statement with ;
-- Example:
-- CREATE TABLE example (
--     id INT NOT NULL AUTO_INCREMENT,
--     name VARCHAR(100) NOT NULL,
--     created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
--     PRIMARY KEY (id)
-- ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;


-- migrate:down
-- Write the SQL that undoes the change above.
-- Example:
-- DROP TABLE IF EXISTS example;

"""


def next_number() -> int:
    numbers = [int(m.group(1)) for f in MIGRATIONS_DIR.iterdir() if (m := FILE_PATTERN.match(f.name))]
    return max(numbers, default=0) + 1


def main() -> None:
    if len(sys.argv) < 2 or not sys.argv[1].strip():
        print('Usage: python migrations/make_migration.py "describe your change"')
        sys.exit(1)

    description = " ".join(sys.argv[1:]).strip()
    slug = re.sub(r"[^a-z0-9]+", "_", description.lower()).strip("_")
    path = MIGRATIONS_DIR / f"{next_number():04d}_{slug}.sql"
    path.write_text(TEMPLATE.format(description=description))
    print(f"Created {path.relative_to(MIGRATIONS_DIR.parent)}")


if __name__ == "__main__":
    main()
