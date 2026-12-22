"""Cart rules as pure, dependency-free functions: quantity limits, line issues and totals.

Money is integer UZS. The cart never reserves stock; checkout re-validates.
"""

from collections.abc import Sequence
from dataclasses import dataclass
from typing import Literal

MAX_LINE_QUANTITY = 99
# The same cap for goods sold by weight, whose quantities are grams (ADR 0020): 50 kg.
MAX_LINE_WEIGHT_G = 50_000
MAX_CART_LINES = 50
# A tracked product with this many sellable units (weight steps, for goods sold by weight) or fewer,
# but some, is "low stock" ("Kam qoldi").
LOW_STOCK_THRESHOLD = 3

CartIssue = Literal["product_inactive", "insufficient_stock"]


class CartError(Exception):
    """Base class for rule violations raised by the cart repository."""


class ProductNotFoundError(CartError):
    pass


class ProductInactiveError(CartError):
    pass


class InsufficientStockError(CartError):
    def __init__(self, available_quantity: int) -> None:
        super().__init__(f"only {available_quantity} in stock")
        self.available_quantity = available_quantity


class QuantityLimitExceededError(CartError):
    pass


class InvalidWeightError(CartError):
    """Goods sold by weight are ordered in whole steps (0.5 kg, 1 kg, ...)."""

    def __init__(self, step_g: int) -> None:
        super().__init__(f"quantity must be a multiple of {step_g} g")
        self.step_g = step_g


class CartLimitReachedError(CartError):
    pass


class CartItemNotFoundError(CartError):
    pass


def sellable_quantity(
    stock_quantity: int | None, safety_stock: int, weight_step_g: int | None = None
) -> int | None:
    """What the online store may sell (ADR 0018): physical stock minus the units kept back for
    walk-in shoppers, never below 0. ``None`` (stock not tracked) stays ``None``.

    Every storefront availability rule (catalog, cart, quote, order) works on this number; the
    repositories select it as the summary's ``stock_quantity``. Goods sold by weight: grams, rounded
    down to whole steps (less than one step cannot be sold).
    """
    if stock_quantity is None:
        return None
    step = weight_step_g or 1
    return max(stock_quantity - max(safety_stock, 0), 0) // step * step


def is_in_stock(stock_quantity: int | None) -> bool:
    """``None`` means stock is not tracked, which counts as always in stock."""
    return stock_quantity is None or stock_quantity > 0


def is_low_stock(stock_quantity: int | None, weight_step_g: int | None = None) -> bool:
    """Tracked, with at least one but at most ``LOW_STOCK_THRESHOLD`` sellable units (steps)."""
    threshold = LOW_STOCK_THRESHOLD * (weight_step_g or 1)
    return stock_quantity is not None and 0 < stock_quantity <= threshold


def line_total(price_uzs: int, quantity: int, *, weighed: bool) -> int:
    """Price of one line. ``price_uzs`` is per piece, or per kg for goods sold by weight, whose
    quantity is grams: rounded half up (the database checks the same formula)."""
    return (price_uzs * quantity + 500) // 1000 if weighed else price_uzs * quantity


def check_requested_quantity(*, quantity: int, weight_step_g: int | None) -> None:
    """One request may ask for at most a full line: more is malformed, not a stock question."""
    if weight_step_g is None and quantity > MAX_LINE_QUANTITY:
        raise QuantityLimitExceededError


def check_line_quantity(
    *, quantity: int, stock_quantity: int | None, weight_step_g: int | None = None
) -> None:
    """Validate the *resulting* quantity of one line for an orderable product.

    Stock is checked first because it carries an actionable number (``available_quantity``).
    """
    if weight_step_g is not None and quantity % weight_step_g != 0:
        raise InvalidWeightError(weight_step_g)
    if stock_quantity is not None and quantity > stock_quantity:
        raise InsufficientStockError(stock_quantity)
    if quantity > (MAX_LINE_QUANTITY if weight_step_g is None else MAX_LINE_WEIGHT_G):
        raise QuantityLimitExceededError


def check_can_add_line(*, existing_lines: int) -> None:
    """A *new* line is refused once the cart already has the maximum number of lines."""
    if existing_lines >= MAX_CART_LINES:
        raise CartLimitReachedError


def line_issue(
    *, is_available: bool, stock_quantity: int | None, quantity: int
) -> CartIssue | None:
    """What (if anything) is wrong with an existing cart line right now."""
    if not is_available:
        return "product_inactive"
    if stock_quantity is not None and quantity > stock_quantity:
        return "insufficient_stock"
    return None


@dataclass(frozen=True, slots=True)
class LineFacts:
    """Facts needed to evaluate one line (``is_available``: product and its categories active)."""

    # Per piece, or per kg when ``weighed``.
    price_uzs: int
    # Pieces, or grams when ``weighed``.
    quantity: int
    is_available: bool
    stock_quantity: int | None
    # Sold by weight (ADR 0020).
    weighed: bool = False


@dataclass(frozen=True, slots=True)
class EvaluatedLine:
    issue: CartIssue | None
    line_total_uzs: int


@dataclass(frozen=True, slots=True)
class CartTotals:
    # Pieces, with every line sold by weight counted as one item.
    item_count: int
    subtotal_uzs: int
    total_uzs: int
    has_issues: bool


def evaluate_line(facts: LineFacts) -> EvaluatedLine:
    """``line_total_uzs`` is always ``line_total``; lines with an issue are excluded later."""
    return EvaluatedLine(
        issue=line_issue(
            is_available=facts.is_available,
            stock_quantity=facts.stock_quantity,
            quantity=facts.quantity,
        ),
        line_total_uzs=line_total(facts.price_uzs, facts.quantity, weighed=facts.weighed),
    )


def evaluate_cart(lines: Sequence[LineFacts]) -> tuple[list[EvaluatedLine], CartTotals]:
    """Evaluate every line, then total only the valid ones.

    ``total_uzs`` equals the subtotal until delivery fees exist (checkout phase).
    """
    evaluated = [evaluate_line(facts) for facts in lines]
    valid = [
        (facts, result)
        for facts, result in zip(lines, evaluated, strict=True)
        if result.issue is None
    ]
    subtotal = sum(result.line_total_uzs for _, result in valid)
    totals = CartTotals(
        item_count=sum(1 if facts.weighed else facts.quantity for facts, _ in valid),
        subtotal_uzs=subtotal,
        total_uzs=subtotal,
        has_issues=len(valid) != len(lines),
    )
    return evaluated, totals
