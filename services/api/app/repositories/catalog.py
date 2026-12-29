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
from typing import Any, Final, Protocol, cast

from sqlalchemy import (
    CTE,
    ColumnElement,
    and_,
    case,
    false,
    func,
    literal,
    null,
    or_,
    select,
    true,
)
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
# Signs that separate words.
_SEPARATORS: Final = ',.;:()"«»%/+&!?*_-'
_SEPARATORS_TO_SPACES = str.maketrans(dict.fromkeys(_SEPARATORS, " "))
_EDGE_SIGNS: Final = ',.;:()"«»!?'
_YO: Final = "\u0451"
_YE: Final = "\u0435"
# Letters of the text ``_search_text`` makes (lowercase, no ``_YO``), for a regex set.
_LETTERS: Final = "a-z\u0430-\u044f\u045e\u049b\u0493\u04b3"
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


def _order_by(sort: ProductSort, found: CTE | None) -> list[ColumnElement[Any]]:
    """Every ordering ends with ``id`` so pages never overlap or skip equal-keyed rows."""
    # Sold-out products after the ones that can be bought.
    sold_out_last = (sellable_stock() == 0).is_(True)
    if sort is ProductSort.RELEVANCE and found is not None:
        # A short name is the thing itself ("Qizil kartoshka"), a long one is made with it.
        return [
            found.c.rank.asc(),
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


def search_words(query: str) -> list[list[str]]:
    """The words of a query, each with its spellings: as typed and in Latin letters.

    Lowercase, without apostrophes, ``_YO`` as ``_YE``, "1.5l" as "1,5" and "l". Signs around a
    word are dropped and those inside it stay ("a_b"); a query of signs alone is looked up as it is.
    """
    text = query.lower().translate(_DROP_APOSTROPHES)
    text = re.sub(r"([0-9])[.,](?=[0-9])", r"\1,", text)
    text = re.sub(rf"([0-9])(?=[{_LETTERS}{_YO}])", r"\1 ", text)
    plain = [word for raw in text.split() if (word := raw.strip(_EDGE_SIGNS))]
    worded = [word for word in plain if any(char.isalnum() for char in word)]
    spelled = []
    for word in (worded or plain)[:MAX_SEARCH_WORDS]:
        spellings = (word.replace(_YO, _YE), to_latin(word).translate(_DROP_APOSTROPHES))
        spelled.append(list(dict.fromkeys(spelling for spelling in spellings if spelling)))
    return spelled


def _search_text(*columns: Any) -> ColumnElement[str]:
    """``columns`` (text, may be NULL) as one text to compare with ``search_words``."""
    joined = func.concat_ws(" ", *columns)
    plain = func.translate(func.lower(joined), _YO + APOSTROPHES, _YE)
    decimals = func.regexp_replace(plain, "([0-9])[.,](?=[0-9])", r"\1,", "g")
    return func.regexp_replace(decimals, f"([0-9])(?=[{_LETTERS}])", r"\1 ", "g")


def product_search(query: str, *, scope: ColumnElement[bool], codes: Sequence[Any]) -> CTE:
    """The products a query finds: a CTE of ``id`` and ``rank``.

    Every word has to be in some name or code, in any order. For each word the products where it
    starts a word win ("cola" finds "Coca-Cola", not "Chocolate"); when there is none, those where
    it does with c and k taken for one letter ("kola"), and then those where it is anywhere inside.
    When no product has all words that way, each may be anywhere inside. ``scope`` selects the
    products this is decided among.

    ``rank`` (lower is better): 0 when every word is a whole word of the name ("non" in "Patir
    non"), 1 when every word starts one, 2 otherwise. No index helps here, which is fine for a
    catalogue of a few thousand rows.
    """
    words = search_words(query)
    if not words:
        return select(Product.id, literal(0).label("rank")).where(false()).cte("search_match")
    names = _search_text(Product.name_uz, Product.name_ru, Product.name_en)
    text = (
        select(
            Product.id.label("id"),
            names.label("names"),
            _search_text(*codes).label("codes"),
        )
        .where(scope)
        .cte("search_text")
        .prefix_with("MATERIALIZED", dialect="postgresql")
    )

    def spaced(value: Any) -> ColumnElement[str]:
        blanks = " " * len(_SEPARATORS)
        return literal(" ").concat(func.translate(value, _SEPARATORS, blanks)).concat(" ")

    spaces = (
        select(
            text.c.id,
            text.c.names,
            text.c.codes,
            spaced(text.c.names).label("name_words"),
            spaced(text.c.codes).label("code_words"),
        )
        .cte("search_spaced")
        .prefix_with("MATERIALIZED", dialect="postgresql")
    )

    def has(value: Any, part: str) -> ColumnElement[bool]:
        return cast("ColumnElement[bool]", value.like(f"%{escape_like(part)}%", escape="\\"))

    flags: list[ColumnElement[bool]] = []
    for n, spellings in enumerate(words):
        starts, folded, inside, in_name, whole = [], [], [], [], []
        for word in spellings:
            inside += [has(spaces.c.names, word), has(spaces.c.codes, word)]
            start = " " + word.translate(_SEPARATORS_TO_SPACES)
            if start.isspace():  # signs alone start no word
                continue
            # The signs inside a word count too: "50%" is not in "50 off".
            signs = has(spaces.c.names, word) if start != f" {word}" else true()
            in_name.append(and_(has(spaces.c.name_words, start), signs))
            whole.append(and_(has(spaces.c.name_words, f"{start} "), signs))
            starts.append(has(spaces.c.code_words, start))
            folded.append(
                has(func.translate(spaces.c.name_words, "c", "k"), start.replace("c", "k"))
            )
        flags += [
            or_(false(), *in_name, *starts).label(f"start_{n}"),
            or_(false(), *folded).label(f"folded_{n}"),
            or_(*inside).label(f"inside_{n}"),
            or_(false(), *in_name).label(f"name_{n}"),
            or_(false(), *whole).label(f"whole_{n}"),
        ]
    word_fit = (
        select(spaces.c.id, *flags)
        .cte("search_word")
        .prefix_with("MATERIALIZED", dialect="postgresql")
    )

    def every(prefix: str) -> ColumnElement[bool]:
        return and_(*(word_fit.c[f"{prefix}_{n}"] for n in range(len(words))))

    def best(n: int) -> ColumnElement[bool]:
        start, fold = word_fit.c[f"start_{n}"], word_fit.c[f"folded_{n}"]
        return case(
            (func.bool_or(start).over(), start),
            (func.bool_or(fold).over(), fold),
            else_=word_fit.c[f"inside_{n}"],
        )

    fit = select(
        word_fit.c.id,
        and_(*(best(n) for n in range(len(words)))).label("close"),
        and_(
            *(or_(word_fit.c[f"folded_{n}"], word_fit.c[f"inside_{n}"]) for n in range(len(words)))
        ).label("loose"),
        case((every("whole"), 0), (every("name"), 1), else_=2).label("rank"),
    ).subquery("search_fit")
    decided = select(fit, func.bool_or(fit.c.close).over().label("any_close")).subquery()
    return (
        select(decided.c.id, decided.c.rank)
        .where(case((decided.c.any_close, decided.c.close), else_=decided.c.loose))
        .cte("search_match")
    )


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

        listed = select(Product)
        found: CTE | None = None
        if query is not None:
            # Among everything on sale, whatever the filters: they narrow a search, never widen it.
            found = product_search(query, scope=product_is_visible(visible), codes=(Product.sku,))
            listed = listed.join(found, found.c.id == Product.id)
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
                listed.with_only_columns(func.count(), maintain_column_froms=True).where(
                    *conditions
                )
            )
        ).scalar_one()
        offset = (page - 1) * page_size
        if offset >= total:
            return ProductPageRecord(items=(), total=total)

        rows = (
            await self._session.execute(
                listed.with_only_columns(*PRODUCT_SUMMARY_COLUMNS, maintain_column_froms=True)
                .where(*conditions)
                .order_by(*_order_by(sort or ProductSort.RELEVANCE, found))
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
