'use client';

import {
  formatQuantity,
  formatWeight,
  type OrderDetail,
  type OrderLine,
  type OrderStatus,
} from '@muniramarket/contracts';
import { Button, EmptyState, ErrorState, Skeleton, formatUZS } from '@muniramarket/ui';
import Link from 'next/link';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { useI18n } from '@/i18n/context';
import { formatDateTime } from '@/i18n/date';
import { formatMessage } from '@/i18n/format';
import { ApiRequestError } from '@/lib/api/errors';
import { getOrder } from '@/lib/api/orders';
import { localizedName } from '@/lib/catalog';
import { formatUzPhone, nationalDigits } from '@/lib/profile/phone';
import { useSession } from '@/lib/session';
import { CheckIcon } from '../icons';
import { SignInPrompt } from '../sign-in-prompt';
import { StatusBadge } from '../status-badge';
import { CARD, LINK_BUTTON_PRIMARY, PAGE_TITLE, ROWS, SECTION_TITLE } from '../ui-classes';
import { CancelOrderSheet } from './cancel-order-sheet';
import { OrderMeta } from './order-meta';
import { OrderNumber } from './order-number';

type Load =
  | { kind: 'loading' }
  | { kind: 'ready'; order: OrderDetail }
  | { kind: 'not_found' }
  | { kind: 'failed' };

function DetailSkeleton({ label }: { label: string }) {
  return (
    <div role="status" aria-label={label} className="flex flex-col gap-3">
      <Skeleton className="h-10 w-2/3" />
      <Skeleton className="h-28 w-full" />
      <Skeleton className="h-40 w-full" />
      <Skeleton className="h-32 w-full" />
    </div>
  );
}

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className={`${CARD} flex min-w-0 flex-col gap-3`}>
      <h2 id={id} className={SECTION_TITLE}>
        {title}
      </h2>
      {children}
    </section>
  );
}

/** A label/value row whose value is the customer's own text: it wraps anywhere, never overflows. */
function Fact({ label, value, testId }: { label: string; value: string | null; testId?: string }) {
  if (value === null || value === '') return null;
  return (
    <div
      className="grid grid-cols-[minmax(5rem,auto)_minmax(0,1fr)] gap-x-3"
      {...(testId === undefined ? {} : { 'data-testid': testId })}
    >
      <dt className="text-muted-foreground">{label}</dt>
      <dd data-user-text className="min-w-0">
        {value}
      </dd>
    </div>
  );
}

/** As the forms show it; anything but a full Uzbek number (an old order) stays as it was stored. */
function displayPhone(phone: string): string {
  return /^\+998\d{9}$/.test(phone) ? formatUzPhone(nationalDigits(phone)) : phone;
}

function LineRow({ line }: { line: OrderLine }) {
  const { dict, locale } = useI18n();
  const name = localizedName(line, locale);
  return (
    <li
      data-testid="order-line"
      className="flex items-start justify-between gap-3 py-2 first:pt-0 last:pb-0"
    >
      <div className="min-w-0">
        <p data-user-text className="font-medium">
          {name}
        </p>
        <p className="text-sm text-muted-foreground">
          {formatMessage(dict.orders.detail.lineBreakdown, {
            quantity: formatQuantity(line.quantity, line.weighed, locale),
            price: formatUZS(line.unit_price_uzs, locale),
            unit: dict.units[line.unit],
          })}
        </p>
        {line.product_id === null ? (
          <p className="text-sm text-muted-foreground">{dict.orders.detail.productRemoved}</p>
        ) : null}
        {line.adjusted ? (
          <p className="text-sm font-medium text-warning" data-testid="order-line-adjusted">
            {formatMessage(dict.orders.detail.lineAdjusted, {
              original: line.weighed
                ? formatWeight(line.original_quantity, locale)
                : `${String(line.original_quantity)} ${dict.units[line.unit]}`,
            })}
          </p>
        ) : null}
      </div>
      <span
        data-money
        className={`shrink-0 font-semibold ${line.quantity === 0 ? 'text-muted-foreground line-through' : ''}`}
      >
        {formatUZS(line.line_total_uzs, locale)}
      </span>
    </li>
  );
}

/** The way an order normally goes; the timeline shows every step, done or still ahead. */
const DELIVERY_PATH: readonly OrderStatus[] = [
  'NEW',
  'CONFIRMED',
  'PICKING',
  'READY_FOR_DELIVERY',
  'OUT_FOR_DELIVERY',
  'DELIVERED',
];

type StepState = 'done' | 'current' | 'upcoming' | 'cancelled';

interface Step {
  status: OrderStatus;
  at: string | null;
  state: StepState;
}

/**
 * Steps to draw. A live order: the whole delivery path, each step done (with the time it happened,
 * when the history has it), current, or still ahead, so the customer sees what comes next. A
 * cancelled order: only what really happened, ending in the cancellation.
 */
function timelineSteps(order: Pick<OrderDetail, 'status' | 'history' | 'created_at'>): Step[] {
  const history =
    order.history.length > 0 ? order.history : [{ status: order.status, at: order.created_at }];
  if (order.status === 'CANCELLED') {
    return history.map((entry, index) => ({
      status: entry.status,
      at: entry.at,
      state:
        index === history.length - 1
          ? entry.status === 'CANCELLED'
            ? 'cancelled'
            : 'current'
          : 'done',
    }));
  }
  const currentIndex = DELIVERY_PATH.indexOf(order.status);
  const lastAt = new Map<OrderStatus, string>();
  for (const entry of history) lastAt.set(entry.status, entry.at);
  return DELIVERY_PATH.map((status, index) => ({
    status,
    at: lastAt.get(status) ?? null,
    state: index < currentIndex ? 'done' : index === currentIndex ? 'current' : 'upcoming',
  }));
}

const DOT: Record<StepState, string> = {
  done: 'bg-foreground text-background',
  current: 'bg-primary text-primary-foreground ring-4 ring-brand-soft',
  upcoming: 'border-2 border-border-strong bg-surface',
  cancelled: 'bg-danger text-white dark:text-background ring-4 ring-danger-soft',
};

function Timeline({ order }: { order: OrderDetail }) {
  const { dict } = useI18n();
  const steps = timelineSteps(order);
  return (
    <ol className="flex flex-col" data-testid="timeline">
      {steps.map((step, index) => {
        const last = index === steps.length - 1;
        const active = step.state === 'current' || step.state === 'cancelled';
        return (
          <li
            key={`${step.status}-${step.at ?? index}`}
            data-state={step.state}
            aria-current={active ? 'step' : undefined}
            className="relative flex gap-3"
          >
            <span aria-hidden="true" className="flex w-5 shrink-0 flex-col items-center">
              <span
                className={`mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full ${DOT[step.state]}`}
              >
                {step.state === 'done' ? (
                  <CheckIcon width={12} height={12} strokeWidth={3} />
                ) : null}
              </span>
              {last ? null : (
                <span
                  data-connector
                  className={`mt-1 mb-0.5 w-0.5 grow rounded-full ${step.state === 'done' ? 'bg-foreground' : 'bg-border'}`}
                />
              )}
            </span>
            {/* The space to the next step is the text's, so the line beside it spans it too. */}
            <div className={`min-w-0 ${last ? 'pb-0.5' : 'pb-4.5'}`}>
              <p
                className={
                  active
                    ? 'font-bold'
                    : step.state === 'upcoming'
                      ? 'font-medium text-muted-foreground'
                      : 'font-medium'
                }
              >
                {dict.orders.status[step.status]}
                {active ? <span className="sr-only"> — {dict.orders.detail.current}</span> : null}
              </p>
              {step.at === null ? null : (
                <p className="text-sm text-muted-foreground">
                  <time dateTime={step.at}>{formatDateTime(step.at)}</time>
                </p>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

export interface OrderDetailViewProps {
  id: string;
  /** `?placed=1`: the customer was just sent here after placing the order. */
  placed: boolean;
  /** `?placed=found`: the order already existed; a retry found it instead of placing another. */
  found?: boolean;
}

/** One order: status and timeline, lines, totals, address, recipient, payment and cancellation. */
export function OrderDetailView({ id, placed, found = false }: OrderDetailViewProps) {
  const { dict, locale } = useI18n();
  const { status, apiFetch, retry } = useSession();
  const [load, setLoad] = useState<Load>({ kind: 'loading' });
  const [sheetOpen, setSheetOpen] = useState(false);
  const [cancelledNotice, setCancelledNotice] = useState(false);
  // Read once: the parameter leaves the URL below, the banner stays for this visit.
  const [welcome] = useState<'placed' | 'found' | null>(
    placed ? (found ? 'found' : 'placed') : null,
  );
  const loaded = load.kind === 'ready';

  // Said once: a reload, a bookmark or a shared link must not announce the order again.
  useEffect(() => {
    if (welcome === null || !loaded) return;
    const url = new URL(window.location.href);
    if (!url.searchParams.has('placed')) return;
    url.searchParams.delete('placed');
    window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`);
  }, [welcome, loaded]);

  const fetchOrder = useCallback(
    async (options: { quiet: boolean } = { quiet: false }) => {
      if (!options.quiet) setLoad({ kind: 'loading' });
      try {
        setLoad({ kind: 'ready', order: await getOrder(apiFetch, id) });
      } catch (error) {
        if (error instanceof ApiRequestError) {
          if (error.code === 'order_not_found' || error.code === 'validation_error') {
            setLoad({ kind: 'not_found' });
            return;
          }
          if (error.code === 'session_required') retry();
        }
        setLoad({ kind: 'failed' });
      }
    },
    [apiFetch, retry, id],
  );

  useEffect(() => {
    if (status !== 'authenticated') return;
    // `fetchOrder` only sets state asynchronously, after the request starts.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void fetchOrder();
  }, [status, fetchOrder]);

  // Without a number yet the page is just "Order" (phones show that word in the header already).
  const untitled = (content: ReactNode) => (
    <>
      <h1 className={`${PAGE_TITLE} max-md:sr-only`}>{dict.pageTitles.order}</h1>
      {content}
    </>
  );

  if (status !== 'authenticated') {
    return untitled(
      status === 'loading' ? (
        <DetailSkeleton label={dict.orders.detail.loadingLabel} />
      ) : (
        <SignInPrompt variant="screen" />
      ),
    );
  }
  if (load.kind === 'loading') {
    return untitled(<DetailSkeleton label={dict.orders.detail.loadingLabel} />);
  }
  if (load.kind === 'not_found') {
    return untitled(
      <EmptyState
        title={dict.orders.detail.notFoundTitle}
        description={dict.orders.detail.notFoundMessage}
        action={
          <Link href={`/${locale}/orders`} className={LINK_BUTTON_PRIMARY}>
            {dict.nav.orders}
          </Link>
        }
      />,
    );
  }
  if (load.kind === 'failed') {
    return untitled(
      <ErrorState
        title={dict.orders.loadFailed}
        retryLabel={dict.orders.retry}
        onRetry={() => void fetchOrder()}
      />,
    );
  }

  const { order } = load;
  const d = dict.orders.detail;
  const { address } = order;

  return (
    <div className="flex min-w-0 flex-col gap-3">
      {welcome !== null && order.status !== 'CANCELLED' ? (
        <div
          role="status"
          data-testid="placed-banner"
          data-found={welcome === 'found' ? 'true' : undefined}
          className={`${CARD} mm-enter flex items-start gap-3`}
        >
          <span
            aria-hidden="true"
            className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground"
          >
            <CheckIcon width={22} height={22} strokeWidth={2.5} />
          </span>
          <div className="flex min-w-0 flex-col gap-0.5">
            <p className="text-lg leading-6 font-bold">
              {welcome === 'found' ? d.foundTitle : d.placedTitle}
            </p>
            <p className="text-sm text-muted-foreground">
              {welcome === 'found' ? d.foundHint : d.placedHint}
            </p>
          </div>
        </div>
      ) : null}
      {cancelledNotice ? (
        <p role="status" data-testid="cancelled-notice" className={`${CARD} mm-enter font-medium`}>
          {dict.orders.cancel.done}
        </p>
      ) : null}

      <header className="flex flex-col gap-2">
        {/* The number needs 16.5rem at this size: a status that leaves it less goes below. */}
        <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
          <h1
            data-user-text
            data-testid="order-number"
            className={`min-w-[min(100%,16.5rem)] flex-1 ${PAGE_TITLE}`}
          >
            <OrderNumber number={order.number} />
          </h1>
          <StatusBadge
            status={order.status}
            label={dict.orders.status[order.status]}
            className="mt-1"
          />
        </div>
        <OrderMeta createdAt={order.created_at} itemCount={order.item_count} />
      </header>

      <div className="grid min-w-0 gap-3 md:grid-cols-2 md:items-start">
        <div className="flex min-w-0 flex-col gap-3">
          <Section id="order-status" title={d.timeline}>
            <Timeline order={order} />
            {order.status === 'CANCELLED' ? (
              <div className="flex flex-col gap-1 border-t border-hairline pt-3">
                <p className="font-medium">{d.cancelReasonHeading}</p>
                {order.cancel_reason === null ? (
                  <p className="text-muted-foreground">{d.cancelledNotice}</p>
                ) : (
                  <p data-user-text data-testid="cancel-reason">
                    {order.cancel_reason}
                  </p>
                )}
              </div>
            ) : null}
          </Section>

          <Section id="order-items" title={d.itemsHeading}>
            <ul className={`flex flex-col ${ROWS}`}>
              {order.items.map((line) => (
                <LineRow key={`${line.sku}-${line.name_uz}`} line={line} />
              ))}
            </ul>
            <div className="flex flex-col gap-1.5 border-t border-hairline pt-3">
              <p className="flex items-baseline justify-between gap-3 text-lg font-bold">
                <span>{d.total}</span>
                <span data-money data-testid="order-total" className="shrink-0">
                  {formatUZS(order.total_uzs, locale)}
                </span>
              </p>
            </div>
          </Section>
        </div>

        <div className="flex min-w-0 flex-col gap-3">
          <Section id="order-delivery" title={d.deliveryHeading}>
            <dl className="flex flex-col gap-1.5">
              <Fact label={d.street} value={address.street} />
              <Fact label={d.house} value={address.house} />
              <Fact label={d.apartment} value={address.apartment} />
              <Fact label={d.entrance} value={address.entrance} />
              <Fact label={d.floor} value={address.floor} />
              <Fact label={d.landmark} value={address.landmark} />
            </dl>
            <p className="text-sm text-muted-foreground" data-testid="order-courier-note">
              {d.courierNote}
            </p>
          </Section>

          <Section id="order-recipient" title={d.recipientHeading}>
            <dl className="flex flex-col gap-1.5">
              <Fact label={d.name} value={order.recipient_name} />
              <Fact label={d.phone} value={displayPhone(order.recipient_phone)} />
            </dl>
          </Section>

          <Section id="order-payment" title={d.paymentHeading}>
            <p>{dict.orders.payment[order.payment_method]}</p>
          </Section>

          {order.comment === null || order.comment === '' ? null : (
            <Section id="order-comment" title={d.commentHeading}>
              <p data-user-text className="whitespace-pre-line" data-testid="order-comment">
                {order.comment}
              </p>
            </Section>
          )}
        </div>
      </div>

      {order.can_cancel ? (
        <Button
          variant="secondary"
          size="lg"
          onClick={() => setSheetOpen(true)}
          data-testid="cancel-order"
          className="min-h-12 rounded-2xl border-transparent bg-surface text-danger sm:self-end"
        >
          {dict.orders.cancel.button}
        </Button>
      ) : null}

      <CancelOrderSheet
        open={sheetOpen}
        orderId={order.id}
        onClose={() => setSheetOpen(false)}
        onCancelled={(updated) => {
          setLoad({ kind: 'ready', order: updated });
          setSheetOpen(false);
          setCancelledNotice(true);
        }}
        onStale={() => void fetchOrder({ quiet: true })}
      />
    </div>
  );
}
