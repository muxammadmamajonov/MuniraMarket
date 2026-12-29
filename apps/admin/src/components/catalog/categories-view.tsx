'use client';

import type {
  AdminCategory,
  AdminCategoryList,
  CategoryCreateRequest,
  CategoryUpdateRequest,
} from '@muniramarket/contracts';
import { Button, EmptyState } from '@muniramarket/ui';
import { useMemo, useRef, useState, type FormEvent } from 'react';
import { useI18n } from '@/i18n/context';
import { formatMessage } from '@/i18n/format';
import type { FieldKey } from '@/i18n/dictionaries/sections/shared';
import { writeErrorMessage } from '@/lib/api/error-messages';
import { FORM_LEVEL, fieldErrorsFrom } from '@/lib/api/field-errors';
import { jsonInit, request } from '@/lib/api/request';
import {
  categoryTree,
  descendantIds,
  indentedLabel,
  isValidImageUrl,
  localName,
} from '@/lib/catalog';
import { formatCount } from '@/lib/format';
import { parseIntegerField } from '@/lib/numbers';
import { SLUG_PATTERN } from '@/lib/slug';
import { useSession } from '@/lib/session';
import { useApiResource } from '@/lib/use-api-resource';
import { useIsPhone } from '@/lib/use-phone';
import { useSingleFlight } from '@/lib/use-single-flight';
import { Alert } from '../ui/alert';
import { GROUP, ROWS } from '../ui/classes';
import { ConfirmDialog } from '../ui/confirm-dialog';
import {
  CheckboxField,
  SelectField,
  TextField,
  integerInputAttrs,
  textInputAttrs,
} from '../ui/fields';
import { Modal } from '../ui/modal';
import { PageHeader } from '../ui/page-header';
import { ProductPhoto } from '../ui/product-photo';
import { SwipeActions } from '../ui/swipe-actions';
import { ResourceView } from '../ui/resource-view';

/** Active / inactive as a switch: the track carries the state, the word says it. */
const SWITCH =
  'inline-flex min-h-11 items-center gap-2 rounded-2xl px-2 text-sm font-semibold ' +
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus ' +
  'transition-transform duration-150 ease-out-strong active:scale-[0.97] motion-reduce:transition-none';

/** Row actions: quiet tinted buttons, so a long list is not a wall of outlines. */
const QUIET_BUTTON =
  'inline-flex min-h-11 items-center justify-center rounded-2xl bg-surface-muted px-3.5 text-sm ' +
  'font-semibold hover:bg-border focus-visible:outline-2 focus-visible:outline-offset-2 ' +
  'focus-visible:outline-focus transition-[transform,background-color] duration-150 ease-out-strong ' +
  'active:scale-[0.97] motion-reduce:transition-none';

type Errors = Partial<Record<FieldKey, string>>;

interface FormState {
  slug: string;
  name_uz: string;
  name_ru: string;
  name_en: string;
  parent_id: string;
  sort_order: string;
  is_active: boolean;
  image_url: string;
}

function toForm(category: AdminCategory | null): FormState {
  return {
    slug: category?.slug ?? '',
    name_uz: category?.name_uz ?? '',
    name_ru: category?.name_ru ?? '',
    name_en: category?.name_en ?? '',
    parent_id: category?.parent_id ?? '',
    sort_order: String(category?.sort_order ?? 0),
    is_active: category?.is_active ?? true,
    image_url: category?.image_url ?? '',
  };
}

function CategoryDialog({
  category,
  all,
  opener,
  onClose,
  onSaved,
}: {
  category: AdminCategory | null;
  all: readonly AdminCategory[];
  opener: HTMLElement | null;
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const { dict, locale } = useI18n();
  const copy = dict.categories.dialog;
  const { apiFetch } = useSession();
  const { pending, run } = useSingleFlight();
  const [form, setForm] = useState<FormState>(toForm(category));
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const formRef = useRef<HTMLFormElement>(null);

  const forbidden = useMemo(
    () => (category === null ? new Set<string>() : descendantIds(all, category.id)),
    [all, category],
  );
  const parentOptions = categoryTree(all, locale)
    .filter(({ category: candidate }) => !forbidden.has(candidate.id))
    .map(({ category: candidate, depth }) => ({
      value: candidate.id,
      label: indentedLabel(localName(candidate, locale), depth),
    }));

  const set = <K extends keyof FormState>(key: K, value: FormState[K], field?: FieldKey) => {
    setForm((previous) => ({ ...previous, [key]: value }));
    if (field !== undefined) setErrors((previous) => ({ ...previous, [field]: undefined }));
  };

  const validate = (): Errors => {
    const found: Errors = {};
    const need = (key: 'name_uz' | 'name_ru') => {
      const text = form[key].trim();
      if (text === '') found[key] = dict.validation.required;
      else if (text.length > 255) found[key] = dict.validation.fields[key];
    };
    need('name_uz');
    need('name_ru');
    if (form.name_en.trim().length > 255) found.name_en = dict.validation.fields.name_en;
    if (form.slug.trim() === '') found.slug = dict.validation.required;
    else if (!SLUG_PATTERN.test(form.slug.trim()) || form.slug.trim().length > 128) {
      found.slug = dict.validation.fields.slug;
    }
    if (typeof parseIntegerField(form.sort_order, { min: -100000, max: 100000 }) !== 'number') {
      found.sort_order = dict.validation.fields.sort_order;
    }
    if (form.image_url.trim() !== '' && !isValidImageUrl(form.image_url.trim())) {
      found.image_url = dict.validation.fields.image_url;
    }
    return found;
  };

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    setFormError(null);
    const found = validate();
    setErrors(found);
    if (Object.keys(found).length > 0) {
      queueMicrotask(() =>
        formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(),
      );
      return;
    }
    const sort = parseIntegerField(form.sort_order, { min: -100000, max: 100000 }) as number;
    const body = {
      slug: form.slug.trim(),
      name_uz: form.name_uz.trim(),
      name_ru: form.name_ru.trim(),
      name_en: form.name_en.trim() === '' ? null : form.name_en.trim(),
      parent_id: form.parent_id === '' ? null : form.parent_id,
      sort_order: sort,
      is_active: form.is_active,
      image_url: form.image_url.trim() === '' ? null : form.image_url.trim(),
    };

    // Only what changed: a full copy would undo what another admin saved meanwhile.
    const changes = Object.fromEntries(
      Object.entries(body).filter(
        ([key, value]) => category === null || category[key as keyof typeof body] !== value,
      ),
    ) as CategoryUpdateRequest;
    if (Object.keys(changes).length === 0) {
      onSaved(dict.categories.noChanges);
      return;
    }

    void run(async () => {
      const result =
        category === null
          ? await request<AdminCategory>(
              apiFetch,
              '/admin/categories',
              jsonInit('POST', body satisfies CategoryCreateRequest),
            )
          : await request<AdminCategory>(
              apiFetch,
              `/admin/categories/${encodeURIComponent(category.id)}`,
              jsonInit('PATCH', changes),
            );
      if (result.ok) {
        onSaved(category === null ? dict.categories.created : dict.categories.saved);
        return;
      }
      const { error } = result;
      if (error.code === 'slug_taken' || error.code === 'category_slug_locked') {
        setErrors({ slug: dict.apiErrors.codes[error.code] });
      } else if (error.code === 'category_cycle') {
        setErrors({ parent_id: dict.apiErrors.codes.category_cycle });
      } else if (error.code === 'category_not_found') {
        setErrors({ parent_id: dict.apiErrors.codes.category_not_found });
      } else if (error.code === 'validation_error') {
        const fields = fieldErrorsFrom(error);
        const next: Errors = {};
        for (const name of Object.keys(fields)) {
          if (name !== FORM_LEVEL && name in dict.validation.fields) {
            next[name as FieldKey] = dict.validation.fields[name as FieldKey];
          }
        }
        setErrors(next);
        setFormError(dict.validation.summary);
      } else {
        setFormError(writeErrorMessage(dict, error));
      }
    });
  };

  return (
    <Modal
      title={category === null ? copy.titleNew : copy.titleEdit}
      onClose={onClose}
      dismissible={!pending}
      returnFocusTo={opener}
    >
      <form ref={formRef} onSubmit={onSubmit} noValidate className="flex flex-col gap-3">
        {formError === null ? null : <Alert tone="error">{formError}</Alert>}
        <TextField
          label={copy.nameUz}
          error={errors.name_uz ?? null}
          testId="category-name-uz"
          input={{
            type: 'text',
            lang: 'uz',
            maxLength: 255,
            value: form.name_uz,
            onChange: (event) => set('name_uz', event.target.value, 'name_uz'),
          }}
        />
        <TextField
          label={copy.nameRu}
          error={errors.name_ru ?? null}
          testId="category-name-ru"
          input={{
            type: 'text',
            lang: 'ru',
            maxLength: 255,
            value: form.name_ru,
            onChange: (event) => set('name_ru', event.target.value, 'name_ru'),
          }}
        />
        <TextField
          label={copy.nameEn}
          optionalLabel={dict.common.optional}
          error={errors.name_en ?? null}
          testId="category-name-en"
          input={{
            type: 'text',
            lang: 'en',
            maxLength: 255,
            value: form.name_en,
            onChange: (event) => set('name_en', event.target.value, 'name_en'),
          }}
        />
        <TextField
          label={copy.slug}
          error={errors.slug ?? null}
          testId="category-slug"
          input={{
            ...textInputAttrs(form.slug, (value) => set('slug', value, 'slug')),
            autoCapitalize: 'none',
            autoCorrect: 'off',
            spellCheck: false,
            maxLength: 128,
          }}
        />
        <SelectField
          label={copy.parent}
          value={form.parent_id}
          onChange={(value) => set('parent_id', value, 'parent_id')}
          options={parentOptions}
          placeholder={copy.noParent}
          error={errors.parent_id ?? null}
          testId="category-parent"
        />
        <TextField
          label={copy.sortOrder}
          error={errors.sort_order ?? null}
          testId="category-sort-order"
          input={integerInputAttrs(
            form.sort_order,
            (value) => set('sort_order', value, 'sort_order'),
            {
              allowNegative: true,
            },
          )}
        />
        <TextField
          label={copy.imageUrl}
          optionalLabel={dict.common.optional}
          hint={copy.imageHint}
          error={errors.image_url ?? null}
          input={{
            type: 'url',
            inputMode: 'url',
            autoCapitalize: 'none',
            autoCorrect: 'off',
            spellCheck: false,
            maxLength: 2048,
            placeholder: 'https://',
            value: form.image_url,
            onChange: (event) => set('image_url', event.target.value, 'image_url'),
          }}
        />
        <CheckboxField
          label={copy.isActive}
          checked={form.is_active}
          onChange={(checked) => set('is_active', checked)}
        />
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="secondary" onClick={onClose} disabled={pending}>
            {dict.common.cancel}
          </Button>
          <Button type="submit" disabled={pending} data-testid="category-save">
            {pending ? dict.common.saving : category === null ? copy.submitNew : copy.submitEdit}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

type DialogState =
  | { kind: 'form'; category: AdminCategory | null; opener: HTMLElement | null }
  | { kind: 'hide' | 'delete'; category: AdminCategory; opener: HTMLElement | null };

/** Category tree: create, edit (incl. parent), activate/deactivate, delete (only when empty). */
export function CategoriesView() {
  const { dict, locale } = useI18n();
  const copy = dict.categories;
  const { apiFetch } = useSession();
  const resource = useApiResource<AdminCategoryList>('/admin/categories');
  const [dialog, setDialog] = useState<DialogState | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [rowError, setRowError] = useState<string | null>(null);
  const { pending, run } = useSingleFlight();
  const phone = useIsPhone();
  // Phones: which row has its actions slid out (one at a time, like iOS).
  const [openRow, setOpenRow] = useState<string | null>(null);

  const rows = useMemo(
    () => categoryTree(resource.data?.items ?? [], locale),
    [resource.data, locale],
  );

  /** Resolves with an error message, or `null` when saved. */
  const setActive = async (category: AdminCategory, active: boolean): Promise<string | null> => {
    const result = await request<AdminCategory>(
      apiFetch,
      `/admin/categories/${encodeURIComponent(category.id)}`,
      jsonInit('PATCH', { is_active: active } satisfies CategoryUpdateRequest),
    );
    if (!result.ok) return writeErrorMessage(dict, result.error);
    setNotice(active ? copy.shown : copy.hidden);
    resource.reload();
    return null;
  };

  /** Showing happens at once; hiding takes the whole branch off the shop, so it is asked first. */
  const toggle = (category: AdminCategory, opener: HTMLElement) => {
    setRowError(null);
    setNotice(null);
    if (category.is_active) setDialog({ kind: 'hide', category, opener });
    else void run(async () => setRowError(await setActive(category, true)));
  };

  const remove = async (category: AdminCategory): Promise<string | null> => {
    const result = await request(
      apiFetch,
      `/admin/categories/${encodeURIComponent(category.id)}`,
      jsonInit('DELETE'),
    );
    if (!result.ok) return writeErrorMessage(dict, result.error);
    setNotice(copy.deleted);
    resource.reload();
    return null;
  };

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title={copy.title}
        actions={
          <Button
            onClick={(event) =>
              setDialog({ kind: 'form', category: null, opener: event.currentTarget })
            }
            data-testid="new-category"
          >
            {copy.newCategory}
          </Button>
        }
      />
      {notice === null ? null : <Alert tone="success">{notice}</Alert>}
      {rowError === null ? null : <Alert tone="error">{rowError}</Alert>}

      <ResourceView resource={resource} loadingLabel={copy.loading}>
        {(data) =>
          data.items.length === 0 ? (
            <EmptyState title={copy.empty} />
          ) : (
            <ul aria-label={copy.list} className={`${GROUP} ${ROWS} overflow-hidden`}>
              {rows.map(({ category, depth }) =>
                phone ? (
                  <li key={category.id} data-testid="category-row">
                    <SwipeActions
                      open={openRow === category.id}
                      onOpenChange={(next) => setOpenRow(next ? category.id : null)}
                      actions={[
                        {
                          label: category.is_active ? copy.hide : copy.show,
                          accessibleName: `${category.is_active ? copy.hide : copy.show}: ${localName(category, locale)}`,
                          tone: category.is_active ? 'neutral' : 'success',
                          disabled: pending,
                          onSelect: (opener) => toggle(category, opener),
                        },
                        {
                          label: copy.remove,
                          accessibleName: `${copy.remove}: ${localName(category, locale)}`,
                          tone: 'danger',
                          onSelect: (opener) => setDialog({ kind: 'delete', category, opener }),
                        },
                      ]}
                    >
                      {/* View first: the row opens the category; its actions slide out on swipe. */}
                      <button
                        type="button"
                        onClick={(event) =>
                          setDialog({ kind: 'form', category, opener: event.currentTarget })
                        }
                        className="flex min-h-[4.5rem] w-full items-center gap-3 py-3 pr-4 text-left transition-colors duration-150 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus active:bg-surface-muted"
                        style={{
                          paddingInlineStart: `${String(1 + Math.min(depth, 5) * 1.25)}rem`,
                        }}
                        aria-label={`${copy.edit}: ${localName(category, locale)}`}
                      >
                        <ProductPhoto src={category.image_url} className="w-12" />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-semibold">
                            {localName(category, locale)}
                          </span>
                          <span className="block truncate text-[13px] text-muted-foreground">
                            {formatMessage(copy.productCount, {
                              count: formatCount(category.product_count),
                            })}
                          </span>
                        </span>
                        {category.is_active ? null : (
                          <span className="inline-flex shrink-0 items-center rounded-full bg-surface-muted px-2.5 py-0.5 text-[13px] leading-5 font-semibold text-muted-foreground">
                            {dict.common.inactive}
                          </span>
                        )}
                      </button>
                    </SwipeActions>
                  </li>
                ) : (
                  <li
                    key={category.id}
                    data-testid="category-row"
                    className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3 pr-3 sm:flex-nowrap sm:pr-4"
                    // Nesting reads as indentation inside the one list (capped, so deep trees fit).
                    style={{ paddingInlineStart: `${String(1 + Math.min(depth, 5) * 1.5)}rem` }}
                  >
                    <ProductPhoto src={category.image_url} className="w-12" />
                    <div className="min-w-0 flex-1 basis-40">
                      <p className="font-semibold break-words">{localName(category, locale)}</p>
                      <p className="text-sm text-muted-foreground break-words [overflow-wrap:anywhere]">
                        <span className="font-mono">{category.slug}</span> ·{' '}
                        {formatMessage(copy.productCount, {
                          count: formatCount(category.product_count),
                        })}{' '}
                        ·{' '}
                        {formatMessage(copy.childCount, {
                          count: formatCount(category.child_count),
                        })}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 max-sm:w-full max-sm:pl-15">
                      <button
                        type="button"
                        aria-pressed={category.is_active}
                        aria-label={formatMessage(copy.toggleLabel, {
                          name: localName(category, locale),
                        })}
                        disabled={pending}
                        onClick={(event) => toggle(category, event.currentTarget)}
                        className={`${SWITCH} disabled:opacity-50`}
                      >
                        <span
                          aria-hidden="true"
                          className={`relative h-6 w-10 shrink-0 rounded-full transition-colors duration-150 ${
                            category.is_active ? 'bg-success' : 'bg-border-strong'
                          }`}
                        >
                          <span
                            className={`absolute top-0.5 left-0.5 size-5 rounded-full bg-white shadow-[0_1px_3px_rgb(0_0_0/0.25)] transition-transform duration-200 ease-out-strong ${
                              category.is_active ? 'translate-x-4' : ''
                            }`}
                          />
                        </span>
                        <span className="w-16 text-left">
                          {category.is_active ? dict.common.active : dict.common.inactive}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={(event) =>
                          setDialog({ kind: 'form', category, opener: event.currentTarget })
                        }
                        className={QUIET_BUTTON}
                      >
                        {copy.edit}
                      </button>
                      <button
                        type="button"
                        onClick={(event) =>
                          setDialog({ kind: 'delete', category, opener: event.currentTarget })
                        }
                        aria-label={`${copy.remove}: ${localName(category, locale)}`}
                        className={`${QUIET_BUTTON} text-danger`}
                      >
                        {copy.remove}
                      </button>
                    </div>
                  </li>
                ),
              )}
            </ul>
          )
        }
      </ResourceView>

      {dialog?.kind === 'form' ? (
        <CategoryDialog
          category={dialog.category}
          all={resource.data?.items ?? []}
          opener={dialog.opener}
          onClose={() => setDialog(null)}
          onSaved={(message) => {
            setDialog(null);
            setNotice(message);
            resource.reload();
          }}
        />
      ) : null}
      {dialog?.kind === 'hide' || dialog?.kind === 'delete' ? (
        <ConfirmDialog
          title={dialog.kind === 'hide' ? copy.deactivate.title : copy.delete.title}
          description={formatMessage(
            dialog.kind === 'hide' ? copy.deactivate.description : copy.delete.description,
            { name: localName(dialog.category, locale) },
          )}
          confirmLabel={dialog.kind === 'hide' ? copy.deactivate.confirm : copy.delete.confirm}
          onConfirm={() =>
            dialog.kind === 'hide' ? setActive(dialog.category, false) : remove(dialog.category)
          }
          onClose={() => setDialog(null)}
          returnFocusTo={dialog.opener}
        />
      ) : null}
    </div>
  );
}
