"""goods sold by weight: grams, not whole kilograms

Revision ID: 0013
Revises: 0012
Create Date: 2026-12-22

ADR 0020. ``products.weight_step_g`` (INTEGER, NULL): the grams one tap adds. While it is set, the
product's ``stock_quantity``, ``safety_stock`` and ``yespos_stock`` and its cart lines are grams
and ``price_uzs`` is per kilogram; NULL (every row after this migration) keeps the old meaning.
``order_items.weighed`` freezes that choice in the order line, and the line total check follows it.

Expand only: no row changes meaning here, so the release still running keeps working. Products are
switched to weight later, after the new API and storefront are live:
the admin panel converts one product, ``infra/neon/sql/30-goods-by-weight.sql`` all of them.

The downgrade refuses while anything is sold by weight: grams would silently become pieces.
"""

# contract: nothing. The line total check is dropped only to be widened in the same transaction:
# every row and write of the previous release (``weighed`` false) passes the new one.

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0013"
down_revision: str | None = "0012"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

LINE_TOTAL = "ck_order_items_line_total_is_product"


def upgrade() -> None:
    op.add_column("products", sa.Column("weight_step_g", sa.Integer(), nullable=True))
    op.create_check_constraint(
        op.f("ck_products_weight_step_is_for_kg"),
        "products",
        "weight_step_g IS NULL OR (unit = 'kg' AND weight_step_g BETWEEN 10 AND 1000)",
    )
    op.add_column(
        "order_items",
        sa.Column("weighed", sa.Boolean(), server_default=sa.text("false"), nullable=False),
    )
    op.drop_constraint(op.f(LINE_TOTAL), "order_items", type_="check")
    op.create_check_constraint(
        op.f(LINE_TOTAL),
        "order_items",
        "line_total_uzs = CASE WHEN weighed THEN (unit_price_uzs * quantity + 500) / 1000 "
        "ELSE unit_price_uzs * quantity END",
    )


def downgrade() -> None:
    op.execute(
        """
        DO $$ BEGIN
          IF EXISTS (SELECT 1 FROM products WHERE weight_step_g IS NOT NULL)
             OR EXISTS (SELECT 1 FROM order_items WHERE weighed) THEN
            RAISE EXCEPTION 'goods are sold by weight: convert them back to pieces first';
          END IF;
        END $$
        """
    )
    op.drop_constraint(op.f(LINE_TOTAL), "order_items", type_="check")
    op.create_check_constraint(
        op.f(LINE_TOTAL), "order_items", "line_total_uzs = unit_price_uzs * quantity"
    )
    op.drop_column("order_items", "weighed")
    op.drop_constraint(op.f("ck_products_weight_step_is_for_kg"), "products", type_="check")
    op.drop_column("products", "weight_step_g")
