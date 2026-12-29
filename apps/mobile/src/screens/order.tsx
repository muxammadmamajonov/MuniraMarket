import {
  formatQuantity,
  formatWeight,
  type OrderDetail,
  type OrderLine,
} from '@muniramarket/contracts';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Stack, router } from 'expo-router';
import { useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/button';
import { Chip } from '@/components/chip';
import { Icon } from '@/components/icon';
import { Fact, Panel } from '@/components/panel';
import { ErrorState, LoadingState, MessageState } from '@/components/screen-state';
import { SignInPrompt } from '@/components/sign-in-prompt';
import { StatusBadge } from '@/components/status-badge';
import { TextField } from '@/components/text-field';
import { useAnnounce } from '@/hooks/use-announce';
import { useFormat } from '@/hooks/use-format';
import { usePalette } from '@/hooks/use-palette';
import { usePullRefresh } from '@/hooks/use-pull-refresh';
import { ApiError } from '@/lib/api';
import { charCount, clampChars } from '@/lib/checkout-form';
import { formatDateTime, timelineSteps } from '@/lib/order-timeline';
import { displayPhone } from '@/lib/phone';
import { useSession } from '@/state/session';
import { SPACE } from '@/theme';

const REASON_MIN = 3;
const REASON_MAX = 300;
/** The shop moves an order along; an open screen follows it. */
const FOLLOW_EVERY_MS = 30_000;

export function OrderScreen({ id, placed }: { id: string; placed: 'new' | 'found' | null }) {
  const palette = usePalette();
  const { t, message, price } = useFormat();
  const { status, user, client, refresh } = useSession();
  const query = useQuery({
    queryKey: ['order', user?.id, id],
    queryFn: () => client.order(id),
    enabled: user !== null,
    refetchInterval: ({ state }) =>
      state.data?.status === 'DELIVERED' || state.data?.status === 'CANCELLED'
        ? false
        : FOLLOW_EVERY_MS,
  });
  const { refreshing, onRefresh } = usePullRefresh(query.refetch);
  const d = t.orders.detail;
  const order = query.data;
  useAnnounce(
    placed === null || order === undefined
      ? null
      : placed === 'new'
        ? `${d.placedTitle} ${d.placedHint}`
        : `${d.foundTitle} ${d.foundHint}`,
  );

  if (status === 'error') return <ErrorState onRetry={() => void refresh()} />;
  if (status === 'anonymous') {
    return (
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        style={{ backgroundColor: palette.background }}
        contentContainerStyle={styles.content}
      >
        <SignInPrompt />
      </ScrollView>
    );
  }
  if (order === undefined) {
    if (query.isError) {
      const missing =
        query.error instanceof ApiError &&
        (query.error.status === 404 || query.error.status === 422);
      return missing ? (
        <MessageState
          icon="receipt"
          title={d.notFoundTitle}
          text={d.notFoundMessage}
          action={{ title: t.orders.title, onPress: () => router.replace('/orders') }}
        />
      ) : (
        <ErrorState onRetry={() => void query.refetch()} />
      );
    }
    return <LoadingState />;
  }

  const { address } = order;
  return (
    <>
      <Stack.Screen options={{ title: `№ ${order.number}` }} />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled"
        style={{ backgroundColor: palette.background }}
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={palette.brandText}
          />
        }
      >
        {placed !== null && order.status !== 'CANCELLED' && (
          <Panel tone="brand">
            <View style={styles.placed}>
              <Icon name="check" size={26} color={palette.brandText} />
              <View style={styles.placedText}>
                <Text style={[styles.placedTitle, { color: palette.text }]}>
                  {placed === 'new' ? d.placedTitle : d.foundTitle}
                </Text>
                <Text style={[styles.text, { color: palette.textMuted }]}>
                  {placed === 'new' ? d.placedHint : d.foundHint}
                </Text>
              </View>
            </View>
          </Panel>
        )}

        <View style={styles.header}>
          <StatusBadge status={order.status} />
          <Text style={[styles.text, { color: palette.textMuted }]}>
            {formatDateTime(order.created_at)} ·{' '}
            {message(t.cart.items, { count: order.item_count })}
          </Text>
        </View>

        <Panel title={d.timeline}>
          <Timeline order={order} />
          {order.status === 'CANCELLED' && (
            <Fact label={d.cancelReasonHeading} value={order.cancel_reason ?? d.cancelledNotice} />
          )}
        </Panel>

        <Panel title={d.itemsHeading}>
          {order.items.map((line, index) => (
            <Line key={line.product_id ?? `gone-${index}`} line={line} />
          ))}
          <View style={[styles.totalRow, { borderTopColor: palette.border }]}>
            <Text style={[styles.total, { color: palette.text }]}>{d.total}</Text>
            <Text style={[styles.total, { color: palette.text }]}>{price(order.total_uzs)}</Text>
          </View>
        </Panel>

        <Panel title={d.deliveryHeading}>
          <Fact label={d.street} value={address.street} />
          <Fact label={d.house} value={address.house} />
          <Fact label={d.apartment} value={address.apartment} />
          <Fact label={d.entrance} value={address.entrance} />
          <Fact label={d.floor} value={address.floor} />
          <Fact label={d.landmark} value={address.landmark} />
          <Text style={[styles.text, { color: palette.textMuted }]}>{d.courierNote}</Text>
        </Panel>

        <Panel title={d.recipientHeading}>
          <Fact label={d.name} value={order.recipient_name} />
          <Fact label={d.phone} value={displayPhone(order.recipient_phone)} />
          <Fact label={d.paymentHeading} value={t.orders.payment[order.payment_method]} />
          <Fact label={d.commentHeading} value={order.comment} />
        </Panel>

        {order.can_cancel && <CancelOrder order={order} />}
      </ScrollView>
    </>
  );
}

function Timeline({ order }: { order: OrderDetail }) {
  const palette = usePalette();
  const { t } = useFormat();
  const steps = timelineSteps(order);
  return (
    <View>
      {steps.map((step, index) => {
        const active = step.state === 'current' || step.state === 'cancelled';
        const color =
          step.state === 'upcoming'
            ? palette.border
            : step.state === 'cancelled'
              ? palette.danger
              : step.state === 'current'
                ? palette.brandText
                : palette.text;
        return (
          <View
            key={`${step.status}-${step.at ?? index}`}
            style={styles.step}
            accessible
            accessibilityState={{ selected: active }}
          >
            <View style={styles.rail}>
              <View style={[styles.dot, { borderColor: color }, active && styles.dotActive]}>
                {step.state === 'done' && <Icon name="check" size={11} color={color} />}
              </View>
              {index < steps.length - 1 && (
                <View
                  style={[
                    styles.connector,
                    { backgroundColor: step.state === 'done' ? palette.text : palette.border },
                  ]}
                />
              )}
            </View>
            <View style={styles.stepText}>
              <Text
                style={[
                  styles.text,
                  { color: step.state === 'upcoming' ? palette.textMuted : palette.text },
                  active && styles.bold,
                ]}
              >
                {t.orders.status[step.status]}
              </Text>
              {step.at !== null && (
                <Text style={[styles.small, { color: palette.textMuted }]}>
                  {formatDateTime(step.at)}
                </Text>
              )}
            </View>
          </View>
        );
      })}
    </View>
  );
}

function Line({ line }: { line: OrderLine }) {
  const palette = usePalette();
  const { t, locale, price, name, unit, message } = useFormat();
  const d = t.orders.detail;
  return (
    <View style={styles.line}>
      <View style={styles.lineText}>
        <Text style={[styles.text, styles.bold, { color: palette.text }]}>{name(line)}</Text>
        <Text style={[styles.small, { color: palette.textMuted }]}>
          {message(d.lineBreakdown, {
            quantity: formatQuantity(line.quantity, line.weighed, locale),
            price: price(line.unit_price_uzs),
            unit: unit(line.unit),
          })}
        </Text>
        {line.product_id === null && (
          <Text style={[styles.small, { color: palette.textMuted }]}>{d.productRemoved}</Text>
        )}
        {line.adjusted && (
          <Text style={[styles.small, { color: palette.warning }]}>
            {message(d.lineAdjusted, {
              original: line.weighed
                ? formatWeight(line.original_quantity, locale)
                : `${line.original_quantity} ${unit(line.unit)}`,
            })}
          </Text>
        )}
      </View>
      <Text style={[styles.lineTotal, { color: palette.text }]}>{price(line.line_total_uzs)}</Text>
    </View>
  );
}

/** Cancelling needs a reason; it is asked for in place, only after the button. */
function CancelOrder({ order }: { order: OrderDetail }) {
  const palette = usePalette();
  const { t, message } = useFormat();
  const { user, client } = useSession();
  const queries = useQueryClient();
  const c = t.orders.cancel;
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [tried, setTried] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const valid = charCount(reason.trim()) >= REASON_MIN;

  const cancel = async () => {
    setTried(true);
    if (!valid || busy) return;
    setBusy(true);
    setFailure(null);
    try {
      const updated = await client.cancelOrder(order.id, reason.trim());
      queries.setQueryData(['order', user?.id, order.id], updated);
      void queries.invalidateQueries({ queryKey: ['orders'] });
    } catch (error) {
      setBusy(false);
      if (error instanceof ApiError && error.code === 'order_not_cancellable') {
        setFailure(c.notCancellable);
        void queries.invalidateQueries({ queryKey: ['order', user?.id, order.id] });
      } else {
        setFailure(error instanceof ApiError && error.status === 0 ? c.network : c.generic);
      }
    }
  };

  if (!open) return <Button title={c.button} variant="secondary" onPress={() => setOpen(true)} />;
  return (
    <Panel title={c.title}>
      <Text style={[styles.text, { color: palette.textMuted }]}>{c.description}</Text>
      <View style={styles.reasons} accessibilityLabel={c.quickLabel}>
        {Object.values(c.quickReasons).map((quick) => (
          <Chip
            key={quick}
            label={quick}
            selected={reason === quick}
            onPress={() => setReason(quick)}
          />
        ))}
      </View>
      <TextField
        label={c.reasonLabel}
        value={reason}
        onChangeText={(text) => setReason(clampChars(text, REASON_MAX))}
        multiline
        error={tried && !valid ? message(c.tooShort, { min: REASON_MIN }) : failure}
      />
      <Button title={c.confirm} onPress={() => void cancel()} loading={busy} />
      <Button title={c.keep} variant="secondary" onPress={() => setOpen(false)} disabled={busy} />
    </Panel>
  );
}

const styles = StyleSheet.create({
  content: { padding: SPACE.lg, gap: SPACE.md, paddingBottom: SPACE.xxl },
  header: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: SPACE.sm },
  placed: { flexDirection: 'row', gap: SPACE.md },
  placedText: { flex: 1, gap: 2 },
  placedTitle: { fontSize: 18, fontWeight: '800' },
  text: { fontSize: 15, lineHeight: 21 },
  small: { fontSize: 13, lineHeight: 18 },
  bold: { fontWeight: '700' },
  step: { flexDirection: 'row', gap: SPACE.md },
  rail: { width: 20, alignItems: 'center' },
  dot: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dotActive: { borderWidth: 6 },
  connector: { width: 2, flexGrow: 1, marginVertical: 3, borderRadius: 1 },
  stepText: { flex: 1, paddingBottom: SPACE.md },
  line: { flexDirection: 'row', gap: SPACE.md, alignItems: 'flex-start' },
  lineText: { flex: 1, gap: 2 },
  lineTotal: { fontSize: 15, fontWeight: '700', fontVariant: ['tabular-nums'] },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: SPACE.md,
  },
  total: { fontSize: 18, fontWeight: '800', fontVariant: ['tabular-nums'] },
  reasons: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.sm },
});
