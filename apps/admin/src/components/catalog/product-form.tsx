'use client';

import type {
  AdminCategoryList,
  AdminProduct,
  ProductUnit,
  ProductUpdateRequest,
} from '@muniramarket/contracts';
import { PRODUCT_UNITS, formatWeight } from '@muniramarket/contracts';
import { Button, EmptyState, ErrorState, Skeleton, formatUZS } from '@muniramarket/ui';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useMemo, useRef, useState, type FormEvent } from 'react';
import { useI18n } from '@/i18n/context';
import { formatMessage } from '@/i18n/format';
import type { AuditField } from '@/i18n/dictionaries/sections/audit';
import type { FieldKey } from '@/i18n/dictionaries/sections/shared';
import { readErrorMessage, writeErrorMessage } from '@/lib/api/error-messages';
import { FORM_LEVEL, fieldErrorsFrom } from '@/lib/api/field-errors';
import { jsonInit, request } from '@/lib/api/request';
import {
  MAX_STOCK,
  WEIGHT_STEPS,
  buildCreateRequest,
  buildUpdateRequest,
  categoryTree,
  emptyProductForm,
  indentedLabel,
  isValidImageUrl,
  localName,
  productToForm,
  rebaseProductForm,
  validateProductForm,
  withSale,
  type ProductFormValues,
} from '@/lib/catalog';
import { formatCount } from '@/lib/format';
import { parseIntegerField } from '@/lib/numbers';
import { photoSrc } from '@/lib/photo';
import { slugFromSku } from '@/lib/slug';
import { useSession } from '@/lib/session';
import { useApiResource } from '@/lib/use-api-resource';
import { useSingleFlight } from '@/lib/use-single-flight';
import { useUnsavedGuard } from '@/lib/use-unsaved-guard';
import { Alert } from '../ui/alert';
import { CARD, SECTION_TITLE, TEXT_LINK } from '../ui/classes';
import { ConfirmDialog } from '../ui/confirm-dialog';
import {
  CheckboxField,
  SelectField,
  TextAreaField,
  TextField,
  integerInputAttrs,
  textInputAttrs,
} from '../ui/fields';
import { PageHeader } from '../ui/page-header';
import { ProductPhoto } from '../ui/product-photo';
import { PermissionDenied } from '../ui/resource-view';
import { ProductStatusBadge, productState } from './product-status';

const productHref = (locale: string, id: string) =>
  `/${locale}/catalog/products/${encodeURIComponent(id)}`;

const productPath = (id: string) => `/admin/products/${encodeURIComponent(id)}`;

const sameForm = (a: ProductFormValues, b: ProductFormValues): boolean =>
  (Object.keys(a) as Array<keyof ProductFormValues>).every((key) => a[key] === b[key]);

type ServerErrors = Partial<Record<FieldKey, string>>;

function FormSkeleton() {
  return (
    <div className="flex flex-col gap-3">
      <Skeleton className="h-10 w-1/2" />
      <Skeleton className="h-48 w-full" />
      <Skeleton className="h-48 w-full" />
    </div>
  );
}

interface FormProps {
  categories: AdminCategoryList['items'];
  product: AdminProduct | null;
  /** Loads the product again (it was archived meanwhile). */
  onReload: () => void;
  created: boolean;
}

function ProductForm({ categories, product: initial, onReload, created }: FormProps) {
  const { dict, locale } = useI18n();
  const copy = dict.products.form;
  const { apiFetch } = useSession();
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const { pending, run } = useSingleFlight();

  const [product, setProduct] = useState<AdminProduct | null>(initial);
  const [values, setValues] = useState<ProductFormValues>(
    initial === null ? emptyProductForm() : productToForm(initial),
  );
  const [slugTouched, setSlugTouched] = useState(initial !== null);
  const [submitted, setSubmitted] = useState(false);
  const [serverErrors, setServerErrors] = useState<ServerErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(created ? copy.created : null);
  const [dialog, setDialog] = useState<{ opener: HTMLElement | null } | null>(null);
  // Somebody else saved first: the fields both sides changed (possibly none).
  const [conflict, setConflict] = useState<AuditField[] | null>(null);

  const archived = product !== null && product.archived_at !== null;
  // The till owns the price and stock of these goods.
  const managed = product !== null && product.managed_by_pos;
  const problems = submitted ? validateProductForm(values, product) : {};

  const dirty = !sameForm(values, product === null ? emptyProductForm() : productToForm(product));
  const guard = useUnsavedGuard(dirty && !archived);

  const set = <K extends keyof ProductFormValues>(key: K, value: ProductFormValues[K]) => {
    setValues((previous) => ({ ...previous, [key]: value }));
    setNotice(null);
  };

  const setSale = (change: Parameters<typeof withSale>[1]) => {
    setValues((previous) => withSale(previous, change));
    setNotice(null);
  };
  const byWeight = values.weight_step !== '';

  // Weights above the limit are named at once: they appear when kilograms turn into grams.
  const tooHeavy = (key: FieldKey): boolean => {
    if (!byWeight || (key !== 'stock_quantity' && key !== 'safety_stock')) return false;
    if (key === 'stock_quantity' && managed) return false;
    const text = key === 'stock_quantity' ? values.stock : values.safety;
    const grams = parseIntegerField(text, { min: 0, max: Number.MAX_SAFE_INTEGER });
    return typeof grams === 'number' && grams > MAX_STOCK;
  };

  const errorFor = (key: FieldKey): string | null => {
    if (tooHeavy(key)) return copy.weightTooHeavy;
    const problem = problems[key];
    if (problem === 'required' && key !== 'category_id' && key !== 'unit') {
      return dict.validation.required;
    }
    if (problem !== undefined) return dict.validation.fields[key];
    return serverErrors[key] ?? null;
  };
  const clearServer = (...keys: FieldKey[]) =>
    setServerErrors((previous) => {
      const next = { ...previous };
      for (const key of keys) delete next[key];
      return next;
    });

  const tree = useMemo(() => categoryTree(categories, locale), [categories, locale]);
  const categoryOptions = tree.map(({ category, depth }) => ({
    value: category.id,
    label:
      indentedLabel(localName(category, locale), depth) +
      (category.is_active ? '' : ` (${dict.common.inactive.toLowerCase()})`),
  }));
  const unitOptions = PRODUCT_UNITS.map((unit) => ({ value: unit, label: dict.units[unit] }));

  const price = parseIntegerField(values.price, { min: 0, max: 1e12 });
  // What the storefront may sell: physical stock minus the units kept for walk-in shoppers.
  const stockNow = parseIntegerField(values.stock, { min: 0, max: 1e6 });
  const safetyNow = parseIntegerField(values.safety, { min: 0, max: 1e6 });
  const sellable = (amount: number) =>
    byWeight ? formatWeight(amount, locale) : formatCount(amount);
  const sellableLabel =
    typeof stockNow === 'number'
      ? sellable(Math.max(stockNow - (typeof safetyNow === 'number' ? safetyNow : 0), 0))
      : dict.products.stockUntracked;
  const imageUrl = values.image_url.trim();
  // Only the store's own photos load here (`lib/photo.ts`, `lib/csp.ts`).
  const previewSrc = isValidImageUrl(imageUrl) ? imageUrl : null;
  const previewElsewhere = previewSrc !== null && photoSrc(previewSrc, 'full') === null;

  const stepOptions = [
    ...new Set<number>([
      ...WEIGHT_STEPS,
      // A step set elsewhere (the API takes any from 10 to 1000 g) must not vanish from the list.
      ...[values.weight_step, String(product?.weight_step_g ?? '')].filter(Boolean).map(Number),
    ]),
  ].sort((a, b) => a - b);

  const handleFailure = (error: Parameters<typeof writeErrorMessage>[1]) => {
    if (error.code === 'validation_error') {
      const fields = fieldErrorsFrom(error);
      const next: ServerErrors = {};
      for (const name of Object.keys(fields)) {
        if (name !== FORM_LEVEL && name in dict.validation.fields) {
          next[name as FieldKey] = dict.validation.fields[name as FieldKey];
        }
      }
      setServerErrors(next);
      setFormError(dict.validation.summary);
      return;
    }
    if (error.code === 'sku_taken') {
      setServerErrors({ sku: dict.apiErrors.codes.sku_taken });
      setFormError(null);
      return;
    }
    if (error.code === 'slug_taken') {
      setServerErrors({ slug: dict.apiErrors.codes.slug_taken });
      setFormError(null);
      return;
    }
    setFormError(writeErrorMessage(dict, error));
    if (error.code === 'product_archived') {
      guard.release();
      onReload();
    }
  };

  /** Shows `next` with `typed` (the admin's changes on top of `before`) carried over to it. */
  const adopt = (next: AdminProduct, typed: ProductFormValues, before: AdminProduct) => {
    const rebased = rebaseProductForm(typed, before, next);
    setProduct(next);
    setValues(rebased.values);
    return rebased;
  };

  /**
   * Saves `typed` over `base`. The API refuses it when somebody (often the till's sync) saved the
   * product meanwhile. Then the changes are carried over to the new version: with nothing changed
   * twice they are saved once more without a word, otherwise the admin looks first.
   */
  const save = async (
    base: AdminProduct,
    typed: ProductFormValues,
    retried = false,
  ): Promise<void> => {
    const changes = buildUpdateRequest(typed, base);
    if (Object.keys(changes).length === 0) {
      setNotice(copy.noChanges);
      return;
    }
    const body: ProductUpdateRequest = { ...changes, expected_updated_at: base.updated_at };
    const result = await request<AdminProduct>(
      apiFetch,
      productPath(base.id),
      jsonInit('PATCH', body),
    );
    if (result.ok) {
      setProduct(result.data);
      setValues(productToForm(result.data));
      setServerErrors({});
      setNotice(copy.saved);
      return;
    }
    if (result.error.code !== 'product_changed' && result.error.code !== 'managed_by_pos') {
      return handleFailure(result.error);
    }
    const fresh = await request<AdminProduct>(apiFetch, productPath(base.id));
    if (!fresh.ok) return handleFailure(fresh.error);
    const rebased = adopt(fresh.data, typed, base);
    // The till took the product over: its price and stock are read-only now.
    if (result.error.code === 'managed_by_pos') return handleFailure(result.error);
    if (fresh.data.archived_at !== null) return;
    const clean =
      rebased.overlapping.length === 0 &&
      Object.keys(validateProductForm(rebased.values, fresh.data)).length === 0;
    if (clean && !retried) return save(fresh.data, rebased.values, true);
    setConflict(rebased.overlapping);
  };

  /** Puts a product that staff marked as sold out back on sale, keeping what was typed. */
  const liftHold = () =>
    run(async () => {
      if (product === null) return;
      setFormError(null);
      setNotice(null);
      const result = await request<AdminProduct>(
        apiFetch,
        productPath(product.id),
        jsonInit('PATCH', { clear_stock_hold: true } satisfies ProductUpdateRequest),
      );
      if (!result.ok) return handleFailure(result.error);
      adopt(result.data, values, product);
      setNotice(result.data.stock_quantity === 0 ? copy.hold.doneEmpty : copy.hold.done);
    });

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    setSubmitted(true);
    setFormError(null);
    setNotice(null);
    setConflict(null);
    if (Object.keys(validateProductForm(values, product)).length > 0) {
      // Move to the first problem so a screen reader and a keyboard user land on it.
      queueMicrotask(() =>
        formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(),
      );
      return;
    }

    void run(async () => {
      if (product === null) {
        const result = await request<AdminProduct>(
          apiFetch,
          '/admin/products',
          jsonInit('POST', buildCreateRequest(values)),
        );
        if (!result.ok) return handleFailure(result.error);
        guard.release();
        router.push(`${productHref(locale, result.data.id)}?created=1`);
        return;
      }
      await save(product, values);
    });
  };

  const archive = async (): Promise<string | null> => {
    if (product === null) return null;
    const result = await request<AdminProduct>(
      apiFetch,
      productPath(product.id),
      jsonInit('DELETE'),
    );
    if (!result.ok) return writeErrorMessage(dict, result.error);
    setProduct(result.data);
    setValues(productToForm(result.data));
    return null;
  };

  const restore = () =>
    run(async () => {
      if (product === null) return;
      setFormError(null);
      const result = await request<AdminProduct>(
        apiFetch,
        `${productPath(product.id)}/restore`,
        jsonInit('POST'),
      );
      if (!result.ok) {
        setFormError(writeErrorMessage(dict, result.error));
        return;
      }
      setProduct(result.data);
      setValues(productToForm(result.data));
      setNotice(copy.restore.done);
    });

  const nameForTitle = product === null ? '' : localName(product, locale);

  return (
    <div className="flex flex-col gap-4">
      <Link
        href={`/${locale}/catalog/products`}
        data-testid="product-back"
        className="inline-flex min-h-11 items-center self-start font-medium underline underline-offset-2"
      >
        ← {copy.back}
      </Link>
      <PageHeader
        title={product === null ? copy.titleNew : nameForTitle}
        subtitle={product === null ? undefined : copy.titleEdit}
        leading={
          product === null ? undefined : (
            <ProductPhoto src={product.image_url} className="w-16 rounded-2xl max-sm:w-14" />
          )
        }
        badge={product === null ? undefined : <ProductStatusBadge state={productState(product)} />}
      />

      {notice === null ? null : <Alert tone="success">{notice}</Alert>}
      {archived ? <Alert tone="warning">{copy.archivedBanner}</Alert> : null}
      {product !== null && product.out_of_stock_hold && !archived ? (
        <Alert tone="warning" testId="stock-hold" className="flex flex-wrap items-center gap-3">
          <span className="min-w-0 flex-1 basis-64">{copy.hold.text}</span>
          <Button
            variant="secondary"
            disabled={pending}
            onClick={() => void liftHold()}
            data-testid="lift-hold"
          >
            {copy.hold.button}
          </Button>
        </Alert>
      ) : null}
      {conflict === null ? null : (
        <Alert tone="warning" testId="product-conflict">
          {copy.conflict.text}
          {conflict.length === 0
            ? null
            : ` ${formatMessage(copy.conflict.fields, {
                fields: conflict.map((field) => dict.audit.fields[field]).join(', '),
              })}`}
        </Alert>
      )}
      {formError === null ? null : <Alert tone="error">{formError}</Alert>}

      <form ref={formRef} onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        <fieldset disabled={archived} className="flex min-w-0 flex-col gap-4">
          <section className={CARD} aria-labelledby="sec-identity">
            <h2 id="sec-identity" className={SECTION_TITLE}>
              {copy.sections.identity}
            </h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField
                label={copy.fields.sku}
                error={errorFor('sku')}
                testId="product-sku"
                input={{
                  ...textInputAttrs(values.sku, (value) => {
                    clearServer('sku');
                    setValues((previous) => ({
                      ...previous,
                      sku: value,
                      // The slug follows the SKU until the admin writes their own.
                      slug: slugTouched ? previous.slug : slugFromSku(value),
                    }));
                    setNotice(null);
                  }),
                  autoCapitalize: 'characters',
                  autoCorrect: 'off',
                  spellCheck: false,
                  maxLength: 64,
                  name: 'sku',
                }}
              />
              <TextField
                label={copy.fields.slug}
                hint={product === null ? copy.fields.slugHint : undefined}
                error={errorFor('slug')}
                testId="product-slug"
                input={{
                  ...textInputAttrs(values.slug, (value) => {
                    clearServer('slug');
                    setSlugTouched(true);
                    set('slug', value);
                  }),
                  autoCapitalize: 'none',
                  autoCorrect: 'off',
                  spellCheck: false,
                  maxLength: 128,
                  name: 'slug',
                }}
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <fieldset className="flex min-w-0 flex-col gap-4">
                <legend className="mb-1 font-semibold">{copy.languageUz}</legend>
                <TextField
                  label={copy.fields.nameUz}
                  error={errorFor('name_uz')}
                  testId="product-name-uz"
                  input={{
                    type: 'text',
                    lang: 'uz',
                    maxLength: 255,
                    value: values.name_uz,
                    name: 'name_uz',
                    onChange: (event) => {
                      clearServer('name_uz');
                      set('name_uz', event.target.value);
                    },
                  }}
                />
                <TextAreaField
                  label={copy.fields.descriptionUz}
                  optionalLabel={dict.common.optional}
                  error={errorFor('description_uz')}
                  testId="product-description-uz"
                  textarea={{
                    lang: 'uz',
                    rows: 4,
                    maxLength: 5000,
                    value: values.description_uz,
                    name: 'description_uz',
                    onChange: (event) => set('description_uz', event.target.value),
                  }}
                />
              </fieldset>
              <fieldset className="flex min-w-0 flex-col gap-4">
                <legend className="mb-1 font-semibold">{copy.languageRu}</legend>
                <TextField
                  label={copy.fields.nameRu}
                  error={errorFor('name_ru')}
                  testId="product-name-ru"
                  input={{
                    type: 'text',
                    lang: 'ru',
                    maxLength: 255,
                    value: values.name_ru,
                    name: 'name_ru',
                    onChange: (event) => {
                      clearServer('name_ru');
                      set('name_ru', event.target.value);
                    },
                  }}
                />
                <TextAreaField
                  label={copy.fields.descriptionRu}
                  optionalLabel={dict.common.optional}
                  error={errorFor('description_ru')}
                  testId="product-description-ru"
                  textarea={{
                    lang: 'ru',
                    rows: 4,
                    maxLength: 5000,
                    value: values.description_ru,
                    name: 'description_ru',
                    onChange: (event) => set('description_ru', event.target.value),
                  }}
                />
              </fieldset>
            </div>
            <TextField
              label={copy.fields.nameEn}
              optionalLabel={dict.common.optional}
              error={errorFor('name_en')}
              testId="product-name-en"
              input={{
                type: 'text',
                lang: 'en',
                maxLength: 255,
                value: values.name_en,
                name: 'name_en',
                onChange: (event) => {
                  clearServer('name_en');
                  set('name_en', event.target.value);
                },
              }}
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="flex min-w-0 flex-col gap-2">
                <SelectField
                  label={copy.fields.category}
                  value={values.category_id}
                  onChange={(value) => {
                    clearServer('category_id');
                    set('category_id', value);
                  }}
                  options={categoryOptions}
                  placeholder={copy.fields.categoryPlaceholder}
                  error={errorFor('category_id')}
                  testId="product-category"
                />
                {categories.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    {copy.noCategories}{' '}
                    <Link href={`/${locale}/catalog/categories`} className={TEXT_LINK}>
                      {dict.nav.items.categories}
                    </Link>
                  </p>
                ) : null}
              </div>
              <SelectField
                label={copy.fields.unit}
                value={values.unit}
                onChange={(value) => setSale({ unit: value as ProductUnit })}
                options={unitOptions}
                error={errorFor('unit')}
                testId="product-unit"
              />
              {values.unit === 'kg' ? (
                <SelectField
                  label={copy.fields.weightStep}
                  value={values.weight_step}
                  onChange={(value) => {
                    clearServer('weight_step_g');
                    setSale({ weight_step: value });
                  }}
                  options={[
                    { value: '', label: copy.fields.weightStepNone },
                    ...stepOptions.map((step) => ({
                      value: String(step),
                      label: formatWeight(step, locale),
                    })),
                  ]}
                  error={errorFor('weight_step_g')}
                  testId="product-weight-step"
                />
              ) : null}
            </div>
          </section>

          <section className={CARD} aria-labelledby="sec-pricing">
            <h2 id="sec-pricing" className={SECTION_TITLE}>
              {copy.sections.pricing}
            </h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField
                label={copy.fields.price}
                error={errorFor('price_uzs')}
                hint={
                  managed
                    ? copy.managedNote
                    : typeof price === 'number'
                      ? formatUZS(price, locale)
                      : undefined
                }
                testId="price-input"
                input={{
                  ...integerInputAttrs(values.price, (value) => {
                    clearServer('price_uzs', 'old_price_uzs');
                    set('price', value);
                  }),
                  readOnly: managed,
                  name: 'price_uzs',
                }}
              />
              <TextField
                label={copy.fields.oldPrice}
                optionalLabel={dict.common.optional}
                hint={copy.fields.oldPriceHint}
                error={errorFor('old_price_uzs')}
                testId="old-price-input"
                input={{
                  ...integerInputAttrs(values.old_price, (value) => {
                    clearServer('old_price_uzs');
                    set('old_price', value);
                  }),
                  name: 'old_price_uzs',
                }}
              />
              <TextField
                label={byWeight ? `${copy.fields.stock} (${dict.units.g})` : copy.fields.stock}
                optionalLabel={dict.common.optional}
                hint={
                  managed
                    ? copy.managedNote
                    : byWeight && typeof stockNow === 'number'
                      ? formatWeight(stockNow, locale)
                      : copy.fields.stockHint
                }
                error={errorFor('stock_quantity')}
                testId="stock-input"
                input={{
                  ...integerInputAttrs(values.stock, (value) => {
                    clearServer('stock_quantity');
                    set('stock', value);
                  }),
                  readOnly: managed,
                  name: 'stock_quantity',
                }}
              />
              <TextField
                label={
                  byWeight
                    ? `${copy.fields.safetyStock} (${dict.units.g})`
                    : copy.fields.safetyStock
                }
                optionalLabel={dict.common.optional}
                hint={formatMessage(copy.fields.safetyStockHint, {
                  sellable: sellableLabel,
                })}
                error={errorFor('safety_stock')}
                testId="safety-stock-input"
                input={{
                  ...integerInputAttrs(values.safety, (value) => {
                    clearServer('safety_stock');
                    set('safety', value);
                  }),
                  name: 'safety_stock',
                }}
              />
              <TextField
                label={copy.fields.sortOrder}
                hint={copy.fields.sortOrderHint}
                error={errorFor('sort_order')}
                testId="sort-order-input"
                input={{
                  ...integerInputAttrs(
                    values.sort_order,
                    (value) => {
                      clearServer('sort_order');
                      set('sort_order', value);
                    },
                    { allowNegative: true },
                  ),
                  name: 'sort_order',
                }}
              />
            </div>
            <CheckboxField
              label={copy.fields.isActive}
              hint={copy.fields.isActiveHint}
              checked={values.is_active}
              onChange={(checked) => set('is_active', checked)}
              testId="product-active"
            />
          </section>

          <section className={CARD} aria-labelledby="sec-image">
            <h2 id="sec-image" className={SECTION_TITLE}>
              {copy.sections.image}
            </h2>
            <div className="flex flex-wrap items-start gap-4">
              <div className="min-w-0 flex-1 basis-64">
                <TextField
                  label={copy.fields.imageUrl}
                  optionalLabel={dict.common.optional}
                  hint={copy.fields.imageHint}
                  error={errorFor('image_url')}
                  testId="product-image-url"
                  input={{
                    type: 'url',
                    inputMode: 'url',
                    autoCapitalize: 'none',
                    autoCorrect: 'off',
                    spellCheck: false,
                    maxLength: 2048,
                    placeholder: 'https://',
                    value: values.image_url,
                    name: 'image_url',
                    onChange: (event) => {
                      clearServer('image_url');
                      set('image_url', event.target.value);
                    },
                  }}
                />
              </div>
              <div className="flex w-36 shrink-0 flex-col gap-1.5">
                <p className="text-sm font-medium">{copy.preview}</p>
                <ProductPhoto
                  src={previewSrc}
                  alt={copy.previewAlt}
                  size="full"
                  className="w-36 rounded-2xl"
                />
              </div>
            </div>
            {previewElsewhere ? (
              <p className="text-sm text-muted-foreground" data-testid="image-preview-note">
                {copy.previewElsewhere}
              </p>
            ) : null}
          </section>
        </fieldset>

        {product === null ? null : (
          <section
            className={CARD}
            aria-label={archived ? copy.restore.button : copy.archive.button}
          >
            {archived ? (
              <>
                <p className="text-muted-foreground">{copy.restore.hint}</p>
                <div>
                  <Button
                    variant="secondary"
                    onClick={() => void restore()}
                    disabled={pending}
                    data-testid="restore-product"
                  >
                    {copy.restore.button}
                  </Button>
                </div>
              </>
            ) : (
              <div>
                <Button
                  variant="secondary"
                  onClick={(event) => setDialog({ opener: event.currentTarget })}
                  disabled={pending}
                  data-testid="archive-product"
                >
                  {copy.archive.button}
                </Button>
              </div>
            )}
          </section>
        )}

        {archived ? null : (
          // Stays in reach at the bottom of a long form (above the phone's bottom bar). The last thing on
          // the page, so its own place is never a gap between two cards.
          <div className="sticky bottom-[calc(4.25rem+env(safe-area-inset-bottom))] z-20 flex flex-wrap items-center gap-3 rounded-3xl bg-surface/85 p-2.5 shadow-[0_8px_28px_-12px_rgb(20_20_22/0.28)] ring-1 ring-hairline backdrop-blur-xl sm:bottom-4">
            <Button
              type="submit"
              disabled={pending}
              data-testid="save-button"
              className="min-h-12 px-6 max-sm:flex-1"
            >
              {pending ? dict.common.saving : product === null ? copy.submitNew : copy.submitEdit}
            </Button>
          </div>
        )}
      </form>

      {dialog === null ? null : (
        <ConfirmDialog
          title={copy.archive.title}
          description={copy.archive.description}
          confirmLabel={copy.archive.confirm}
          onConfirm={archive}
          onClose={() => setDialog(null)}
          returnFocusTo={dialog.opener}
        />
      )}
      {guard.leaving === null ? null : (
        <ConfirmDialog
          title={copy.leave.title}
          description={copy.leave.description}
          confirmLabel={copy.leave.confirm}
          onConfirm={() => {
            guard.leaving?.go();
            return Promise.resolve(null);
          }}
          onClose={guard.stay}
          returnFocusTo={guard.leaving.opener}
        />
      )}
    </div>
  );
}

/** Create (`id` omitted) or edit a product. Loads the category list, and the product when editing. */
export function ProductFormView({ id }: { id?: string }) {
  const { dict, locale } = useI18n();
  const params = useSearchParams();
  const categories = useApiResource<AdminCategoryList>('/admin/categories');
  const product = useApiResource<AdminProduct>(
    id === undefined ? null : `/admin/products/${encodeURIComponent(id)}`,
  );

  const back = (
    <Link
      href={`/${locale}/catalog/products`}
      className="inline-flex min-h-11 items-center self-start font-medium underline underline-offset-2"
    >
      ← {dict.products.form.back}
    </Link>
  );

  const loading =
    categories.status === 'loading' || (id !== undefined && product.status === 'loading');
  if (loading) {
    return (
      <div className="flex flex-col gap-4">
        {back}
        <div role="status" aria-label={dict.products.form.loading}>
          <FormSkeleton />
        </div>
      </div>
    );
  }

  // A failed reload of something that is already here must not throw the form away.
  const failure =
    (categories.data === null ? categories.error : null) ??
    (product.data === null ? product.error : null);
  if (failure !== null) {
    if (failure.code === 'forbidden') return <PermissionDenied />;
    return (
      <div className="flex flex-col gap-4">
        {back}
        {failure.code === 'product_not_found' || failure.code === 'not_found' ? (
          <EmptyState
            title={dict.products.form.notFoundTitle}
            description={dict.products.form.notFoundMessage}
          />
        ) : (
          <ErrorState
            title={dict.errors.title}
            description={readErrorMessage(dict, failure)}
            retryLabel={dict.errors.retry}
            onRetry={() => {
              categories.reload();
              product.reload();
            }}
          />
        )}
      </div>
    );
  }

  const loaded = product.data;
  return (
    <ProductForm
      // A new key after every reload re-initialises the form from the fresh product.
      key={`${loaded?.id ?? 'new'}|${loaded?.updated_at ?? ''}`}
      categories={categories.data?.items ?? []}
      product={loaded}
      created={params.get('created') === '1'}
      onReload={() => product.reload()}
    />
  );
}
