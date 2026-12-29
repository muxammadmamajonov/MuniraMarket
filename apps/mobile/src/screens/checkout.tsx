import {
  PAYMENT_METHODS,
  formatQuantity,
  isWeighed,
  type CartLine,
  type OrderDetail,
} from '@muniramarket/contracts';
import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useRef, useState, type ReactNode, type RefObject } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type ScrollViewInstance,
  type TextInputInstance,
} from 'react-native';

import { AddressMap } from '@/components/address-map';
import { Button } from '@/components/button';
import { Icon } from '@/components/icon';
import { Panel } from '@/components/panel';
import { PhoneCard } from '@/components/phone-card';
import { ErrorState, LoadingState, MessageState } from '@/components/screen-state';
import { SignInPrompt } from '@/components/sign-in-prompt';
import { TextField } from '@/components/text-field';
import { useAnnounce } from '@/hooks/use-announce';
import { useCheckout, type PriceChange } from '@/hooks/use-checkout';
import { useFormat } from '@/hooks/use-format';
import { usePalette } from '@/hooks/use-palette';
import { formatAddressLine, sameAddress, savedAddressTitle, savedToAddress } from '@/lib/address';
import { isRetrySafe, type CheckoutFailure } from '@/lib/checkout-failure';
import {
  LIMITS,
  clampChars,
  firstInvalidField,
  type FieldError,
  type FieldName,
} from '@/lib/checkout-form';
import { maskUzPhoneInput } from '@/lib/phone';
import { useSession } from '@/state/session';
import { RADIUS, SPACE, TAP } from '@/theme';

export function CheckoutScreen() {
  const palette = usePalette();
  const { status, refresh } = useSession();
  if (status === 'loading') return <LoadingState />;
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
  return <CheckoutForm />;
}

function CheckoutForm() {
  const palette = usePalette();
  const { t, message, price } = useFormat();
  const { user } = useSession();
  const queries = useQueryClient();
  const c = t.checkout;
  const [mapOpen, setMapOpen] = useState(false);
  const scroll = useRef<ScrollViewInstance>(null);
  const nameInput = useRef<TextInputInstance>(null);
  const phoneInput = useRef<TextInputInstance>(null);
  const topsRef = useRef<Tops>({});

  const checkout = useCheckout((order: OrderDetail, replayed: boolean) => {
    queries.setQueryData(['order', user?.id, order.id], order);
    void queries.invalidateQueries({ queryKey: ['orders'] });
    router.replace({
      pathname: '/orders/[id]',
      params: { id: order.id, placed: replayed ? 'found' : 'new' },
    });
  });
  const { load, values, setField, errors, readyQuote, quote, cooldown, submitting } = checkout;

  const errorText = (error: FieldError | undefined): string | null =>
    error === undefined
      ? null
      : error.kind === 'tooShort'
        ? message(c.errors.tooShort, { min: error.limit ?? 0 })
        : error.kind === 'tooLong'
          ? message(c.errors.tooLong, { max: error.limit ?? 0 })
          : c.errors[error.kind];

  if (load.kind === 'loading') return <LoadingState />;
  if (load.kind === 'failed') return <ErrorState onRetry={checkout.reload} />;
  if (load.kind === 'empty') {
    const { recovered } = load;
    return recovered === null ? (
      <MessageState
        icon="cart"
        title={c.emptyTitle}
        text={c.emptyHint}
        action={{ title: c.toCatalog, onPress: () => router.dismissTo('/catalog') }}
      />
    ) : (
      <MessageState
        icon="receipt"
        title={c.recovered.title}
        text={message(c.recovered.hint, { number: recovered.number })}
        action={{
          title: c.recovered.action,
          onPress: () =>
            router.replace({
              pathname: '/orders/[id]',
              params: { id: recovered.id, placed: 'found' },
            }),
        }}
      />
    );
  }

  const submit = async () => {
    const invalid = await checkout.submit();
    if (invalid === null) return;
    const first = firstInvalidField(invalid);
    if (first === null) return;
    const top = topsRef.current[first === 'recipientPhone' ? 'recipientName' : first] ?? 0;
    scroll.current?.scrollTo({ y: Math.max(0, top - SPACE.lg) });
    const input: RefObject<TextInputInstance | null> | null =
      first === 'recipientName' ? nameInput : first === 'recipientPhone' ? phoneInput : null;
    input?.current?.focus();
  };

  const lines = readyQuote?.items ?? load.cart.items;
  const total = readyQuote?.total_uzs ?? load.cart.total_uzs;
  const blocked = readyQuote !== null && !readyQuote.can_place_order;
  const phoneMissing = user?.phone_verified !== true;
  const address = values.address;
  const words = t.address;

  return (
    <>
      <ScrollView
        ref={scroll}
        contentInsetAdjustmentBehavior="automatic"
        automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        style={{ backgroundColor: palette.background }}
        contentContainerStyle={styles.content}
      >
        <PhoneCard checkout />

        <Anchor name="address" topsRef={topsRef}>
          <Panel title={c.sections.delivery}>
            {checkout.saved.map((entry) => {
              const option = savedToAddress(entry);
              return (
                <Choice
                  key={entry.id}
                  title={savedAddressTitle(entry, words)}
                  text={formatAddressLine(option, words)}
                  selected={address !== null && sameAddress(address, option)}
                  onPress={() => setField('address', option)}
                />
              );
            })}
            {address !== null &&
              !checkout.saved.some((entry) => sameAddress(savedToAddress(entry), address)) && (
                <Choice
                  title={formatAddressLine(address, words)}
                  text={address.landmark}
                  selected
                  onPress={() => setMapOpen(true)}
                />
              )}
            <Button
              title={
                address === null
                  ? words.choosePrompt
                  : checkout.saved.length > 0
                    ? words.newAddress
                    : words.change
              }
              icon="pin"
              variant={address === null ? 'primary' : 'secondary'}
              onPress={() => setMapOpen(true)}
            />
            <ErrorText text={errorText(errors.address)} />
          </Panel>
        </Anchor>

        <Anchor name="recipientName" topsRef={topsRef}>
          <Panel title={c.sections.recipient}>
            <TextField
              ref={nameInput}
              label={c.labels.recipientName}
              value={values.recipientName}
              onChangeText={(text) =>
                setField('recipientName', clampChars(text, LIMITS.recipientName.max))
              }
              error={errorText(errors.recipientName)}
              autoComplete="name"
              textContentType="name"
              returnKeyType="next"
              onSubmitEditing={() => phoneInput.current?.focus()}
            />
            <TextField
              ref={phoneInput}
              label={c.labels.recipientPhone}
              prefix="+998"
              value={values.recipientPhone}
              onChangeText={(text) => setField('recipientPhone', maskUzPhoneInput(text))}
              error={errorText(errors.recipientPhone)}
              keyboardType="number-pad"
              autoComplete="tel"
              textContentType="telephoneNumber"
            />
          </Panel>
        </Anchor>

        <Anchor name="paymentMethod" topsRef={topsRef}>
          <Panel title={c.sections.payment}>
            <View accessibilityRole="radiogroup" style={styles.choices}>
              {PAYMENT_METHODS.map((method) => (
                <Choice
                  key={method}
                  title={t.orders.payment[method]}
                  selected={values.paymentMethod === method}
                  onPress={() => setField('paymentMethod', method)}
                />
              ))}
            </View>
            <ErrorText text={errorText(errors.paymentMethod)} />
            <Text style={[styles.note, { color: palette.textMuted }]}>{c.paymentHint}</Text>
          </Panel>
        </Anchor>

        <Anchor name="comment" topsRef={topsRef}>
          <Panel>
            <TextField
              label={c.labels.comment}
              hint={c.optional}
              value={values.comment}
              onChangeText={(text) => setField('comment', clampChars(text, LIMITS.comment.max))}
              placeholder={c.commentPlaceholder}
              error={errorText(errors.comment)}
              multiline
            />
          </Panel>
        </Anchor>

        <Panel title={c.sections.summary}>
          {lines.map((line) => (
            <SummaryLine key={line.product.id} line={line} />
          ))}
          <View style={[styles.totalRow, { borderTopColor: palette.border }]}>
            <Text style={[styles.total, { color: palette.text }]}>{c.summary.total}</Text>
            <Text style={[styles.total, { color: palette.text }]}>{price(total)}</Text>
          </View>
          <Text style={[styles.note, { color: palette.textMuted }]}>
            {quote.kind === 'loading' ? c.summary.calculating : c.courierNote}
          </Text>
          {blocked && (
            <>
              <ErrorText text={c.summary.cartIssues} />
              <Button
                title={c.failures.goToCart}
                variant="secondary"
                onPress={() => router.dismissTo('/cart')}
              />
            </>
          )}
          {quote.kind === 'failed' && (
            <>
              <ErrorText
                text={
                  quote.failure.kind === 'rate_limited'
                    ? message(c.failures.rateLimited, { seconds: quote.failure.seconds })
                    : c.summary.quoteFailed
                }
              />
              <RetryButton cooldown={cooldown} onPress={() => void checkout.refreshQuote()} />
            </>
          )}
        </Panel>

        <Notice
          failure={checkout.failure}
          priceChange={checkout.priceChange}
          lines={lines}
          cooldown={cooldown}
          busy={submitting}
          onRetry={() => void submit()}
        />

        {checkout.priceChange === null && (
          <Button
            title={c.submit}
            onPress={() => void submit()}
            loading={submitting}
            disabled={phoneMissing || blocked || cooldown > 0 || quote.kind === 'loading'}
          />
        )}
        {phoneMissing && (
          <Text style={[styles.note, styles.centered, { color: palette.textMuted }]}>
            {t.phone.checkoutTitle}
          </Text>
        )}
      </ScrollView>
      <AddressMap
        visible={mapOpen}
        address={address}
        onClose={() => setMapOpen(false)}
        onPick={(picked) => {
          setField('address', picked);
          setMapOpen(false);
        }}
      />
    </>
  );
}

type Tops = Partial<Record<FieldName, number>>;

/** Remembers where a block starts, so a mistake in it can be scrolled to. */
function Anchor({
  name,
  topsRef,
  children,
}: {
  name: FieldName;
  topsRef: RefObject<Tops>;
  children: ReactNode;
}) {
  return (
    <View
      onLayout={({ nativeEvent }) => {
        topsRef.current[name] = nativeEvent.layout.y;
      }}
    >
      {children}
    </View>
  );
}

function ErrorText({ text }: { text: string | null }) {
  const palette = usePalette();
  useAnnounce(text);
  if (text === null) return null;
  return <Text style={[styles.text, { color: palette.danger }]}>{text}</Text>;
}

function RetryButton({
  cooldown,
  busy = false,
  onPress,
}: {
  cooldown: number;
  busy?: boolean;
  onPress: () => void;
}) {
  const { t, message } = useFormat();
  const f = t.checkout.failures;
  return (
    <Button
      title={
        cooldown > 0 ? `${f.retry} ${message(f.retryCountdown, { seconds: cooldown })}` : f.retry
      }
      variant="secondary"
      onPress={onPress}
      disabled={cooldown > 0}
      loading={busy}
    />
  );
}

/** What went wrong while placing the order and what to do next. */
function Notice({
  failure,
  priceChange,
  lines,
  cooldown,
  busy,
  onRetry,
}: {
  failure: CheckoutFailure | null;
  priceChange: PriceChange | null;
  lines: readonly CartLine[];
  cooldown: number;
  busy: boolean;
  onRetry: () => void;
}) {
  const palette = usePalette();
  const { t, locale, price, message } = useFormat();
  const f = t.checkout.failures;
  useAnnounce(
    priceChange === null
      ? null
      : message(f.priceChanged, { from: price(priceChange.from), to: price(priceChange.to) }),
  );

  if (priceChange !== null) {
    return (
      <Panel title={f.priceChangedTitle} tone="brand">
        <Text style={[styles.text, { color: palette.text }]}>
          {message(f.priceChanged, {
            from: price(priceChange.from),
            to: price(priceChange.to),
          })}
        </Text>
        <Button title={t.checkout.confirmNewTotal} onPress={onRetry} loading={busy} />
      </Panel>
    );
  }
  if (failure === null || failure.kind === 'price_changed') return null;

  const text = (): string => {
    switch (failure.kind) {
      case 'insufficient_stock': {
        if (failure.available === null) return f.insufficientStockUnknown;
        const line = lines.find((entry) => entry.product.id === failure.productId);
        return message(f.insufficientStock, {
          available: formatQuantity(
            failure.available,
            line !== undefined && isWeighed(line.product),
            locale,
          ),
        });
      }
      case 'product_inactive':
        return f.productInactive;
      case 'cart_empty':
        return f.cartEmpty;
      case 'phone_verification_required':
        return t.phone.checkoutText;
      case 'too_many_open_orders':
        return f.tooManyOpenOrders;
      case 'validation':
        return failure.unmapped > 0 ? f.unmapped : t.checkout.errors.formInvalid;
      case 'rate_limited':
        return message(f.rateLimited, { seconds: failure.seconds });
      case 'session':
        return f.session;
      case 'blocked':
        return f.blocked;
      case 'network':
        return f.network;
      case 'server':
        return f.server;
      case 'key_conflict':
        return f.keyConflict;
    }
  };
  const toCart =
    failure.kind === 'insufficient_stock' ||
    failure.kind === 'product_inactive' ||
    failure.kind === 'cart_empty';

  return (
    <Panel>
      <ErrorText text={text()} />
      {isRetrySafe(failure) && <RetryButton cooldown={cooldown} busy={busy} onPress={onRetry} />}
      {toCart && (
        <Button title={f.goToCart} variant="secondary" onPress={() => router.dismissTo('/cart')} />
      )}
      {failure.kind === 'too_many_open_orders' && (
        <Button title={f.goToOrders} variant="secondary" onPress={() => router.push('/orders')} />
      )}
    </Panel>
  );
}

function SummaryLine({ line }: { line: CartLine }) {
  const palette = usePalette();
  const { t, locale, price, name, unit, message } = useFormat();
  const weighed = isWeighed(line.product);
  return (
    <View style={styles.line}>
      <View style={styles.lineText}>
        <Text style={[styles.text, { color: palette.text }]}>{name(line.product)}</Text>
        <Text style={[styles.note, { color: palette.textMuted }]}>
          {message(t.orders.detail.lineBreakdown, {
            quantity: formatQuantity(line.quantity, weighed, locale),
            price: price(line.product.price_uzs),
            unit: unit(line.product.unit),
          })}
        </Text>
        {line.issue !== null && (
          <Text style={[styles.note, { color: palette.danger }]}>
            {line.issue === 'product_inactive'
              ? t.checkout.issueInactive
              : message(t.checkout.issueStock, {
                  available: formatQuantity(line.product.stock_quantity ?? 0, weighed, locale),
                })}
          </Text>
        )}
      </View>
      {line.issue === null && (
        <Text style={[styles.lineTotal, { color: palette.text }]}>
          {price(line.line_total_uzs)}
        </Text>
      )}
    </View>
  );
}

function Choice({
  title,
  text,
  selected,
  onPress,
}: {
  title: string;
  text?: string;
  selected: boolean;
  onPress: () => void;
}) {
  const palette = usePalette();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      style={({ pressed }) => [
        styles.choice,
        {
          backgroundColor: palette.background,
          borderColor: selected ? palette.brandText : palette.border,
          opacity: pressed ? 0.8 : 1,
        },
      ]}
    >
      <View style={styles.lineText}>
        <Text style={[styles.text, styles.bold, { color: palette.text }]}>{title}</Text>
        {text !== undefined && text !== '' && text !== title && (
          <Text style={[styles.note, { color: palette.textMuted }]}>{text}</Text>
        )}
      </View>
      {selected && <Icon name="check" size={20} color={palette.brandText} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  content: { padding: SPACE.lg, gap: SPACE.md, paddingBottom: SPACE.xxl },
  choices: { gap: SPACE.sm },
  choice: {
    minHeight: TAP + 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.md,
    paddingHorizontal: SPACE.md,
    paddingVertical: SPACE.sm,
    borderWidth: 1,
    borderRadius: RADIUS.sm,
    borderCurve: 'continuous',
  },
  text: { fontSize: 15, lineHeight: 21 },
  bold: { fontWeight: '600' },
  note: { fontSize: 13, lineHeight: 18 },
  centered: { textAlign: 'center' },
  line: { flexDirection: 'row', alignItems: 'flex-start', gap: SPACE.md },
  lineText: { flex: 1, gap: 2 },
  lineTotal: { fontSize: 15, fontWeight: '700', fontVariant: ['tabular-nums'] },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: SPACE.md,
  },
  total: { fontSize: 19, fontWeight: '800', fontVariant: ['tabular-nums'] },
});
