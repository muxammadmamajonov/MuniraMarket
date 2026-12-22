"""Public catalog reads behind a small interface so routes can be tested without a database.

Visibility rule used everywhere: a category is *visible* when it and every ancestor is active; a
product is *visible* when it is active and its category is visible. An inactive category therefore
hides its whole subtree and all products in it.
"""

import re
import uuid
from collections import defaultdict
from collections.abc import Sequence
from dataclasses import dataclass
from enum import StrEnum
from typing import Any, Final, Protocol

from sqlalchemy import CTE, ColumnElement, and_, case, func, literal, null, or_, select, true
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.catalog import Category, Product
from app.models.enums import Unit


class ProductSort(StrEnum):
    NEWEST = "newest"
    PRICE_ASC = "price_asc"
    PRICE_DESC = "price_desc"
    NAME = "name"
    RELEVANCE = "relevance"


class CategoryNotFoundError(Exception):
    """Unknown slug, or the category (or one of its ancestors) is inactive."""


@dataclass(frozen=True, slots=True)
class CategoryNodeRecord:
    id: uuid.UUID
    slug: str
    name_uz: str
    name_ru: str
    name_en: str | None
    image_url: str | None
    sort_order: int
    children: tuple["CategoryNodeRecord", ...]


@dataclass(frozen=True, slots=True)
class CategoryRefRecord:
    id: uuid.UUID
    slug: str
    name_uz: str
    name_ru: str
    name_en: str | None


@dataclass(frozen=True, slots=True)
class ProductSummaryRecord:
    id: uuid.UUID
    slug: str
    sku: str
    name_uz: str
    name_ru: str
    name_en: str | None
    unit: Unit
    price_uzs: int
    old_price_uzs: int | None
    stock_quantity: int | None
    image_url: str | None
    category_id: uuid.UUID
    # Grams per step when sold by weight (ADR 0020); ``None``: by the piece.
    weight_step_g: int | None = None


@dataclass(frozen=True, slots=True)
class ProductDetailRecord:
    summary: ProductSummaryRecord
    description_uz: str | None
    description_ru: str | None
    brand: str | None
    category: CategoryRefRecord


@dataclass(frozen=True, slots=True)
class ProductPageRecord:
    items: tuple[ProductSummaryRecord, ...]
    total: int


class CatalogRepository(Protocol):
    async def list_category_tree(self) -> list[CategoryNodeRecord]: ...

    async def list_products(
        self,
        *,
        category_slug: str | None,
        query: str | None,
        in_stock_only: bool = False,
        on_sale_only: bool = False,
        sort: ProductSort | None,
        page: int,
        page_size: int,
    ) -> ProductPageRecord:
        """Raises ``CategoryNotFoundError`` for an unknown or hidden ``category_slug``.

        ``in_stock_only`` keeps untracked products (``stock_quantity IS NULL``) and tracked ones
        with sellable stock left (above the safety stock), the same rule as ``is_in_stock``.
        ``on_sale_only`` keeps products whose old price is above the current one (a discount).
        """
        ...

    async def get_product_by_slug(self, slug: str) -> ProductDetailRecord | None: ...


# --- pure helpers -------------------------------------------------------------------------------


# Every mark people type for the apostrophe in Uzbek Latin letters.
APOSTROPHES: Final = "'`\u00b4\u2018\u2019\u02bb\u02bc"
MAX_SEARCH_WORDS: Final = 8
_PUNCTUATION: Final = '[[:space:],.;:()"«»%/+&!?*_-]+'
_DROP_APOSTROPHES = str.maketrans("", "", APOSTROPHES)
_CYRILLIC_TO_LATIN = str.maketrans(
    dict(zip("абвгдезийклмнопрстуфхыэўқғҳ", "abvgdeziyklmnoprstufxieoqgh", strict=True))
    | {"ё": "yo", "ж": "j", "ц": "ts", "ч": "ch", "ш": "sh", "щ": "sh"}
    | {"ю": "yu", "я": "ya", "ъ": "", "ь": ""}
)


def to_latin(text: str) -> str:
    """Cyrillic letters as Uzbek Latin without apostrophes; everything else stays."""
    return text.lower().translate(_CYRILLIC_TO_LATIN)


def escape_like(value: str) -> str:
    """Escape backslash, ``%`` and ``_`` so input matches literally under ``ESCAPE '\\'``."""
    return value.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


@dataclass(frozen=True, slots=True)
class CategoryRow:
    id: uuid.UUID
    parent_id: uuid.UUID | None
    slug: str
    name_uz: str
    name_ru: str
    name_en: str | None
    image_url: str | None
    sort_order: int


def build_category_tree(rows: Sequence[CategoryRow]) -> list[CategoryNodeRecord]:
    """Nest already-ordered rows under their parents, keeping the given order at every level.

    Rows whose parent is not part of ``rows`` are dropped (they are not reachable from a root).
    """
    by_parent: dict[uuid.UUID | None, list[CategoryRow]] = defaultdict(list)
    for row in rows:
        by_parent[row.parent_id].append(row)

    def nodes(parent_id: uuid.UUID | None) -> tuple[CategoryNodeRecord, ...]:
        return tuple(
            CategoryNodeRecord(
                id=row.id,
                slug=row.slug,
                name_uz=row.name_uz,
                name_ru=row.name_ru,
                name_en=row.name_en,
                image_url=row.image_url,
                sort_order=row.sort_order,
                children=nodes(row.id),
            )
            for row in by_parent.get(parent_id, [])
        )

    return list(nodes(None))


def total_pages(total: int, page_size: int) -> int:
    return -(-total // page_size)


# --- SQL building blocks (shared with the cart repository) ---------------------------------------


def visible_category_cte() -> CTE:
    """Categories that are active with all ancestors active (recursive CTE from the roots down)."""
    roots = (
        select(Category.id, Category.parent_id, Category.slug)
        .where(Category.parent_id.is_(None), Category.is_active.is_(True))
        .cte("visible_category", recursive=True)
    )
    children = (
        select(Category.id, Category.parent_id, Category.slug)
        .join(roots, Category.parent_id == roots.c.id)
        .where(Category.is_active.is_(True))
    )
    return roots.union_all(children)


def product_is_visible(visible: CTE) -> ColumnElement[bool]:
    return and_(Product.is_active.is_(True), Product.category_id.in_(select(visible.c.id)))


def sellable_stock() -> ColumnElement[int | None]:
    """SQL twin of ``app.domain.cart.sellable_quantity``: ``NULL`` while stock is not tracked,
    else ``stock_quantity - safety_stock``, never below 0 (ADR 0018), in whole steps
    for goods sold by weight (ADR 0020)."""
    step = func.coalesce(Product.weight_step_g, 1)
    return case(
        (Product.stock_quantity.is_(None), null()),
        else_=func.greatest(Product.stock_quantity - Product.safety_stock, 0).op("/")(step) * step,
    )


# ``stock_quantity`` here is the SELLABLE quantity (``sellable_stock``), never the physical stock:
# the storefront sells, shows and validates against what is left after the safety stock.
PRODUCT_SUMMARY_COLUMNS = (
    Product.id,
    Product.slug,
    Product.sku,
    Product.name_uz,
    Product.name_ru,
    Product.name_en,
    Product.unit,
    Product.weight_step_g,
    Product.price_uzs,
    Product.old_price_uzs,
    sellable_stock().label("stock_quantity"),
    Product.image_url,
    Product.category_id,
)


def summary_from_row(row: Any) -> ProductSummaryRecord:
    """Build a record from any row selecting ``PRODUCT_SUMMARY_COLUMNS``."""
    return ProductSummaryRecord(
        id=row.id,
        slug=row.slug,
        sku=row.sku,
        name_uz=row.name_uz,
        name_ru=row.name_ru,
        name_en=row.name_en,
        unit=row.unit,
        weight_step_g=row.weight_step_g,
        price_uzs=row.price_uzs,
        old_price_uzs=row.old_price_uzs,
        stock_quantity=row.stock_quantity,
        image_url=row.image_url,
        category_id=row.category_id,
    )


def _search_rank(query: str) -> ColumnElement[int]:
    """How well a found product fits the words (lower is better): 0 when every word is a whole word
    of the name ("non" in "Patir non"), 1 when every word starts one, 2 when it is only somewhere
    inside ("non" in "Danone"). Names are compared like ``search_filter`` does."""
    # Letters and digits only, so no word can carry a LIKE wildcard.
    bare = query.lower().translate(_DROP_APOSTROPHES)
    words = [word for word in re.split(r"[\W_]+", bare) if word][:MAX_SEARCH_WORDS]
    if not words:
        return literal(0)
    names = func.concat(
        " ",
        func.translate(Product.name_uz, APOSTROPHES, ""),
        " ",
        Product.name_ru,
        " ",
        func.coalesce(Product.name_en, ""),
        " ",
    )
    text = func.regexp_replace(func.lower(names), _PUNCTUATION, " ", "g")

    def every(end: str) -> ColumnElement[bool]:
        return and_(
            *(
                or_(
                    *(
                        text.like(f"% {spelling}{end}")
                        for spelling in sorted({word, to_latin(word).translate(_DROP_APOSTROPHES)})
                    )
                )
                for word in words
            )
        )

    return case((every(" %"), 0), (every("%"), 1), else_=2)


def _order_by(sort: ProductSort, query: str | None) -> list[ColumnElement[Any]]:
    """Every ordering ends with ``id`` so pages never overlap or skip equal-keyed rows."""
    # Sold-out products after the ones that can be bought.
    sold_out_last = (sellable_stock() == 0).is_(True)
    if sort is ProductSort.RELEVANCE and query is not None:
        # A short name is the thing itself ("Qizil kartoshka"), a long one is made with it.
        return [
            _search_rank(query),
            sold_out_last,
            func.length(Product.name_uz),
            Product.created_at.desc(),
            Product.id.desc(),
        ]
    match sort:
        case ProductSort.NEWEST | ProductSort.RELEVANCE:
            return [sold_out_last, Product.created_at.desc(), Product.id.desc()]
        case ProductSort.PRICE_ASC:
            return [Product.price_uzs.asc(), Product.id.asc()]
        case ProductSort.PRICE_DESC:
            return [Product.price_uzs.desc(), Product.id.asc()]
        case ProductSort.NAME:
            return [Product.name_uz.asc(), Product.id.asc()]


def search_filter(query: str, *columns: Any) -> ColumnElement[bool]:
    """Every word of ``query`` appears in one of ``columns``, in any order.

    The Uzbek name is also compared without apostrophes and with the word in Latin
    letters, so any spelling finds it; that comparison cannot use the trigram index, which is fine
    for a catalogue of a few thousand rows.
    """
    bare_name = func.translate(Product.name_uz, APOSTROPHES, "")
    conditions: list[ColumnElement[bool]] = []
    for word in query.split()[:MAX_SEARCH_WORDS]:
        pattern = f"%{escape_like(word)}%"
        arms = [column.ilike(pattern, escape="\\") for column in columns]
        latin = to_latin(word).translate(_DROP_APOSTROPHES)
        if latin:
            arms.append(bare_name.ilike(f"%{escape_like(latin)}%", escape="\\"))
        conditions.append(or_(*arms))
    return and_(*conditions) if conditions else true()


def _search_filter(query: str) -> ColumnElement[bool]:
    return search_filter(query, Product.name_uz, Product.name_ru, Product.name_en, Product.sku)


# --- SQLAlchemy implementation -------------------------------------------------------------------


class SqlAlchemyCatalogRepository:
    def __init__(self, session: AsyncSession) -> None:
        self._session = session

    async def list_category_tree(self) -> list[CategoryNodeRecord]:
        visible = visible_category_cte()
        statement = (
            select(
                Category.id,
                Category.parent_id,
                Category.slug,
                Category.name_uz,
                Category.name_ru,
                Category.name_en,
                Category.image_url,
                Category.sort_order,
            )
            .join(visible, visible.c.id == Category.id)
            .order_by(Category.sort_order, Category.name_uz, Category.id)
        )
        rows = (await self._session.execute(statement)).all()
        return build_category_tree(
            [
                CategoryRow(
                    id=row.id,
                    parent_id=row.parent_id,
                    slug=row.slug,
                    name_uz=row.name_uz,
                    name_ru=row.name_ru,
                    name_en=row.name_en,
                    image_url=row.image_url,
                    sort_order=row.sort_order,
                )
                for row in rows
            ]
        )

    async def list_products(
        self,
        *,
        category_slug: str | None,
        query: str | None,
        in_stock_only: bool = False,
        on_sale_only: bool = False,
        sort: ProductSort | None,
        page: int,
        page_size: int,
    ) -> ProductPageRecord:
        visible = visible_category_cte()
        conditions: list[ColumnElement[bool]] = [Product.is_active.is_(True)]

        if category_slug is None:
            conditions.append(Product.category_id.in_(select(visible.c.id)))
        else:
            category_id = (
                await self._session.execute(
                    select(visible.c.id).where(visible.c.slug == category_slug)
                )
            ).scalar_one_or_none()
            if category_id is None:
                raise CategoryNotFoundError(category_slug)
            # The category and all of its visible descendants (a recursive walk over `visible`).
            subtree = (
                select(visible.c.id)
                .where(visible.c.id == category_id)
                .cte("subtree", recursive=True)
            )
            subtree = subtree.union_all(
                select(visible.c.id).join(subtree, visible.c.parent_id == subtree.c.id)
            )
            conditions.append(Product.category_id.in_(select(subtree.c.id)))

        if query is not None:
            conditions.append(_search_filter(query))
        if in_stock_only:
            conditions.append(
                or_(
                    Product.stock_quantity.is_(None),
                    sellable_stock() > 0,
                )
            )
        if on_sale_only:
            conditions.append(Product.old_price_uzs > Product.price_uzs)

        total = (
            await self._session.execute(
                select(func.count()).select_from(Product).where(*conditions)
            )
        ).scalar_one()
        offset = (page - 1) * page_size
        if offset >= total:
            return ProductPageRecord(items=(), total=total)

        rows = (
            await self._session.execute(
                select(*PRODUCT_SUMMARY_COLUMNS)
                .where(*conditions)
                .order_by(*_order_by(sort or ProductSort.RELEVANCE, query))
                .limit(page_size)
                .offset(offset)
            )
        ).all()
        return ProductPageRecord(items=tuple(summary_from_row(row) for row in rows), total=total)

    async def get_product_by_slug(self, slug: str) -> ProductDetailRecord | None:
        visible = visible_category_cte()
        statement = (
            select(
                *PRODUCT_SUMMARY_COLUMNS,
                Product.description_uz,
                Product.description_ru,
                Product.brand,
                Category.slug.label("category_slug"),
                Category.name_uz.label("category_name_uz"),
                Category.name_ru.label("category_name_ru"),
                Category.name_en.label("category_name_en"),
            )
            .join(Category, Category.id == Product.category_id)
            .where(Product.slug == slug, product_is_visible(visible))
        )
        row = (await self._session.execute(statement)).first()
        if row is None:
            return None
        return ProductDetailRecord(
            summary=summary_from_row(row),
            description_uz=row.description_uz,
            description_ru=row.description_ru,
            brand=row.brand,
            category=CategoryRefRecord(
                id=row.category_id,
                slug=row.category_slug,
                name_uz=row.category_name_uz,
                name_ru=row.category_name_ru,
                name_en=row.category_name_en,
            ),
        )
