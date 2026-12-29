import type {
  OrderStatus,
  PaymentMethod,
  ProductUnit,
  TelegramOidcFailureStatus,
  UserRole,
} from '@muniramarket/contracts';
import type { Locale } from '../locale';
import type { AuditDict } from './sections/audit';
import type { CategoriesDict } from './sections/categories';
import type { CsvDict } from './sections/csv';
import type { DashboardDict } from './sections/dashboard';
import type { ProductsDict } from './sections/products';
import type {
  ApiErrorsDict,
  CommonDict,
  NavDict,
  PermissionDict,
  ValidationDict,
} from './sections/shared';
import type { UsersDict } from './sections/users';

/**
 * Shape every dictionary must satisfy. `uz.ts` and `ru.ts` are both typed as `Dictionary`, so a
 * missing or extra key in either file is a compile-time error. Strings with `{name}` placeholders
 * go through `formatMessage` (`../format.ts`).
 */
export interface Dictionary {
  meta: {
    title: string;
    description: string;
  };
  header: {
    appName: string;
    /** Small tag under the logo that marks the back office ("Admin panel"). */
    brandTag: string;
    logout: string;
    language: { label: string; names: Record<Locale, string> };
  };
  auth: {
    checking: string;
    retry: string;
    signInTitle: string;
    signInHint: string;
    /** The "Sign in with Telegram" button. */
    loginButton: string;
    /** Button label while the sign-in is starting (before the browser leaves for Telegram). */
    loginStarting: string;
    /** Inline error: the sign-in could not be started (generic). */
    loginStartFailed: string;
    notConfiguredTitle: string;
    notConfiguredMessage: string;
    configFailed: string;
    accessDeniedTitle: string;
    accessDeniedMessage: string;
    accountBlocked: string;
    rateLimited: string;
    serviceUnavailable: string;
    sessionFailed: string;
    /** `/<locale>/auth/telegram`: heading when Telegram sign-in did not complete. */
    callbackTitle: string;
    /** Message per `?status=` of the sign-in failure page (unknown values use `failed`). */
    callbackStatus: Record<TelegramOidcFailureStatus, string>;
    callbackBack: string;
    /** Button that starts a new sign-in after a failure. */
    tryAgain: string;
    /** `{code}`: the short request id ("support code") of a failed request. */
    supportCode: string;
    /** What to do with the support code. */
    supportCodeHint: string;
    /** Short line under the sign-in card: who may use this panel. */
    staffOnly: string;
  };
  orders: {
    title: string;
    filterLabel: string;
    filterAll: string;
    loading: string;
    empty: string;
    emptyFiltered: string;
    /** Button that reloads the list now (the list also reloads by itself). */
    refresh: string;
    /** Banner after a background reload found orders the operator had not seen; `{count}`. */
    newOrders: string;
    columns: { number: string; status: string; items: string; total: string; created: string };
    pagination: { label: string; previous: string; next: string; pageOf: string };
  };
  order: {
    back: string;
    title: string;
    notFoundTitle: string;
    notFoundMessage: string;
    loading: string;
    createdAt: string;
    payment: string;
    items: { title: string; sku: string };
    totals: { subtotal: string; total: string };
    recipient: { title: string; name: string; phone: string };
    address: {
      title: string;
      street: string;
      house: string;
      apartment: string;
      entrance: string;
      floor: string;
      landmark: string;
      /** External link that opens Yandex Go with a courier order to the delivery point. */
      callYandex: string;
    };
    comment: string;
    cancelReason: string;
    timeline: { title: string; created: string; reason: string };
    actions: { title: string; none: string; cancel: string; working: string };
    cancelDialog: {
      title: string;
      description: string;
      reasonLabel: string;
      reasonInvalid: string;
      confirm: string;
      dismiss: string;
    };
    /** Asked before a step that cannot be undone ("delivered" is final). */
    confirmFinal: { title: string; description: string; confirm: string; dismiss: string };
    notices: {
      conflict: string;
      updated: string;
      /** A background refresh found a new status. */
      changedElsewhere: string;
    };
    errors: { invalidTransition: string; failed: string };
    /** A line the shop no longer has (ADR 0018): lower its quantity while picking. */
    adjust: {
      button: string;
      title: string;
      description: string;
      quantityLabel: string;
      quantityHint: string;
      reasonLabel: string;
      reasons: string[];
      reasonInvalid: string;
      markOutOfStock: string;
      markOutOfStockHint: string;
      /** Shown before saving with "mark as out of stock" on: it zeroes the product everywhere. */
      markOutWarning: string;
      markOutConfirm: string;
      back: string;
      confirm: string;
      dismiss: string;
      adjustedFrom: string;
      done: string;
      cancelledAll: string;
      historyTitle: string;
      outOfStockNote: string;
      errors: {
        notAdjustable: string;
        invalidQuantity: string;
        failed: string;
      };
    };
  };
  status: Record<OrderStatus, string>;
  /** Label of the button that moves an order *to* the given status. */
  actions: Record<OrderStatus, string>;
  roles: Record<UserRole, string>;
  payment: Record<PaymentMethod, string>;
  units: Record<ProductUnit, string>;
  errors: {
    title: string;
    message: string;
    retry: string;
    /** Above data that a failed background reload left in place. */
    stale: string;
    /** Unknown admin URL (`not-found.tsx`). */
    notFoundTitle: string;
    notFoundMessage: string;
    forbidden: string;
    rateLimited: string;
    serviceUnavailable: string;
  };
  nav: NavDict;
  common: CommonDict;
  permission: PermissionDict;
  validation: ValidationDict;
  apiErrors: ApiErrorsDict;
  dashboard: DashboardDict;
  products: ProductsDict;
  categories: CategoriesDict;
  csv: CsvDict;
  users: UsersDict;
  audit: AuditDict;
}
