"""link products to YesPOS (marketplace product sync)

Revision ID: 0010
Revises: 0009
Create Date: 2026-12-17

``products.yespos_id`` (INTEGER, NULL, unique): the YesPOS product a row is kept in step with.
NULL means the product is managed by hand only; the sync never touches it.

Additive: a nullable column without a default does not rewrite the table, and the release that
is still running ignores it. The downgrade drops the link, so a later sync would not recognise
the products it created before (their SKUs and slugs still prevent duplicates).
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0010"
down_revision: str | None = "0009"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("products", sa.Column("yespos_id", sa.Integer(), nullable=True))
    op.create_unique_constraint(op.f("uq_products_yespos_id"), "products", ["yespos_id"])


def downgrade() -> None:
    op.drop_constraint(op.f("uq_products_yespos_id"), "products", type_="unique")
    op.drop_column("products", "yespos_id")
