"""optional English names of products, categories and order lines

Revision ID: 0011
Revises: 0010
Create Date: 2026-12-17

- ``products.name_en``, ``categories.name_en`` (VARCHAR(255), NULL): NULL means "not translated".
- ``order_items.name_en``: the product's English name when the order was placed, like the other
  snapshot columns. Existing lines stay NULL.
- ``ix_products_name_en_trgm`` backs the catalog ``ILIKE '%q%'`` search, as ``name_uz`` and
  ``name_ru`` have (``pg_trgm`` is there since 0002).

Additive: nullable columns without a default do not rewrite the tables, and the release that is
still running ignores them. The table-level grants of the runtime role cover the new columns. The
downgrade drops every English name.
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0011"
down_revision: str | None = "0010"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

TABLES = ("products", "categories", "order_items")


def upgrade() -> None:
    for table in TABLES:
        op.add_column(table, sa.Column("name_en", sa.String(length=255), nullable=True))
    op.create_index(
        "ix_products_name_en_trgm",
        "products",
        ["name_en"],
        unique=False,
        postgresql_using="gin",
        postgresql_ops={"name_en": "gin_trgm_ops"},
    )


def downgrade() -> None:
    op.drop_index("ix_products_name_en_trgm", table_name="products")
    for table in reversed(TABLES):
        op.drop_column(table, "name_en")
