# ADR 0020 — Goods sold by weight

- Status: accepted
- Builds on: [0009](0009-checkout-orders.md), [0018](0018-stock-shortage-and-safety-stock.md),
  [0019](0019-expand-then-contract-migrations.md)

## Context

Potatoes, nuts, sausage and loose sweets are weighed at the till, but the store sold them like
bottles: whole kilograms only. A customer could not order half a kilo, a kilogram of nuts at
160 000 so'm was the smallest order, and the fractional POS stock (`7.21`) was rounded down to `7`.

## Decision

- **`products.weight_step_g`** (integer, null). Null: sold by the piece, as before. Set (only with
  `unit = 'kg'`, 10 to 1000): the product is sold by weight. Its `stock_quantity`, `safety_stock`,
  `yespos_stock` and cart quantities are **grams**, `price_uzs` stays **per kilogram**, and one tap
  adds one step. Quantities stay integers everywhere; there is no decimal column and no float money.
- **Line total** = `(price per kg × grams + 500) / 1000` in whole so'm (half up). The same formula is
  in the API, in the check on `order_items` and in `packages/contracts/src/sale.ts`, which every
  client uses for steps, limits and wording.
- **Orders remember the measure** (`order_items.weighed`), so switching a product later does not
  change old orders. Code that gives stock back converts between the two.
- **Rules**: an order takes whole steps, at most 50 kg a line (pieces: 99). Staff may lower a weighed
  line to any gram when picking, because the scales rarely stop at 1.500 kg. What can be sold is
  rounded down to whole steps. `item_count` counts a weighed line as one item.
- **YesPOS sync** writes grams for these products and creates new ones with a step: 500 g up to
  40 000 so'm per kg, 100 g above. The admin panel can change the step, or turn sale by weight on and
  off; stock and open carts are converted in the same transaction.
- **Telegram messages** need no change: a weighed line is announced in grams.

## Rollout

Migration 0013 only adds columns and changes no meaning. Order: migration, API, web and admin, then
[`30-goods-by-weight.sql`](../infra/neon/sql/30-goods-by-weight.sql) once. Rolling the API back after
that script needs the products switched back first: the old release would read grams as kilograms.

## Alternatives

- _Decimal kilograms._ Every quantity column, check and client type would change for all products,
  and float arithmetic would creep into money.
- _A separate product per weight_ ("Potatoes 500 g", "Potatoes 1 kg"). Splits one POS item over
  several stock figures.
