"""out-of-stock hold for YesPOS products, and an index on order lines by product

Revision ID: 0014
Revises: 0013
Create Date: 2026-12-24

ADR 0018. ``products.out_of_stock_hold`` (INTEGER, NULL, >= 0): set when staff mark a
YesPOS-linked product out of stock at picking, to the stock YesPOS reported then
(``yespos_stock``, in the same measure). While it is set the product stays at stock 0, whatever
the sync brings; it goes away when YesPOS reports more than this figure, or an admin lifts it.

``ix_order_items_product_id``: returning stock and the sync's "units held by open orders" look
order lines up by product.

Additive: a nullable column without a default does not rewrite the table and the release still
running ignores it. The index is built inside the migration's transaction, which blocks writes to
``order_items`` (not reads) while it runs: milliseconds at a few thousand lines. ``lock_timeout``
makes the migration give up, changing nothing, instead of queueing every checkout behind it when
something else holds the table. The table-level grants of the runtime role cover both.
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0014"
down_revision: str | None = "0013"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.execute("SET LOCAL lock_timeout = '5s'")
    op.add_column("products", sa.Column("out_of_stock_hold", sa.Integer(), nullable=True))
    op.create_check_constraint(
        op.f("ck_products_out_of_stock_hold_non_negative"),
        "products",
        "out_of_stock_hold IS NULL OR out_of_stock_hold >= 0",
    )
    op.create_index("ix_order_items_product_id", "order_items", ["product_id"])


def downgrade() -> None:
    op.drop_index("ix_order_items_product_id", table_name="order_items")
    op.drop_constraint(
        op.f("ck_products_out_of_stock_hold_non_negative"), "products", type_="check"
    )
    op.drop_column("products", "out_of_stock_hold")
