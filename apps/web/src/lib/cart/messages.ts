import { formatQuantity, type Locale } from '@muniramarket/contracts';
import { ApiRequestError } from '@/lib/api/errors';
import type { Dictionary } from '@/i18n';
import { formatMessage } from '@/i18n/format';

/**
 * Customer-facing message for a failed "add to cart" call. Shared by the product page and the
 * product cards so both say the same thing. A lost session is retried through `retrySession` so
 * the sign-in prompt can take over.
 */
export function addToCartErrorMessage(
  error: unknown,
  dict: Dictionary,
  /** How the product is sold: the API answers in grams for goods sold by weight. */
  sale: { weighed: boolean; locale: Locale },
  retrySession: () => void,
): string {
  if (!(error instanceof ApiRequestError)) return dict.product.errors.generic;
  switch (error.code) {
    case 'insufficient_stock':
      return formatMessage(dict.product.errors.insufficientStock, {
        available: formatQuantity(error.availableQuantity ?? 0, sale.weighed, sale.locale),
      });
    case 'product_inactive':
    case 'product_not_found':
      return dict.product.errors.productInactive;
    case 'cart_limit_reached':
      return dict.product.errors.cartLimit;
    case 'session_required':
      // The session expired underneath us; re-establish it so the sign-in prompt can take over.
      retrySession();
      return dict.product.errors.generic;
    default:
      return dict.product.errors.generic;
  }
}
