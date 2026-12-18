"""keep the stock YesPOS reported for linked products

Revision ID: 0012
Revises: 0011
Create Date: 2026-12-18

``products.yespos_stock`` (INTEGER, NULL, >= 0): the whole stock YesPOS reported at the last sync,
0 when the product was missing or unpriced there; NULL for products the sync does not manage.
``stock_quantity`` stays the sellable figure (YesPOS stock less what open orders hold, never
below 0); this column lets a cancelled or shortened order give back only what YesPOS really has
when the orders held more than that.

Additive: a nullable column without a default does not rewrite the table, the release still
running ignores it, and the next sync fills it. The table-level grants of the runtime role cover
it. The downgrade drops it; returns then add the units back unchecked, as before.
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0012"
down_revision: str | None = "0011"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("products", sa.Column("yespos_stock", sa.Integer(), nullable=True))
    op.create_check_constraint(
        op.f("ck_products_yespos_stock_non_negative"),
        "products",
        "yespos_stock IS NULL OR yespos_stock >= 0",
    )


def downgrade() -> None:
    op.drop_constraint(op.f("ck_products_yespos_stock_non_negative"), "products", type_="check")
    op.drop_column("products", "yespos_stock")
