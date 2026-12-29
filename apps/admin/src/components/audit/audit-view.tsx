'use client';

import type { AuditEntry, AuditPage } from '@muniramarket/contracts';
import { EmptyState } from '@muniramarket/ui';
import Link from 'next/link';
import { useId } from 'react';
import { useI18n } from '@/i18n/context';
import {
  AUDIT_ACTIONS,
  AUDIT_ENTITY_TYPES,
  type AuditAction,
  type AuditEntityType,
} from '@/i18n/dictionaries/sections/audit';
import { formatMessage } from '@/i18n/format';
import { auditDetailLines } from '@/lib/audit';
import { formatCount, formatDateTime } from '@/lib/format';
import { parseChoice, parsePageParam } from '@/lib/list-params';
import { useApiResource } from '@/lib/use-api-resource';
import { useUrlParams } from '@/lib/use-url-params';
import { FilterSheet } from '../ui/filter-sheet';
import { DataTable, type Column } from '../ui/data-table';
import { PageHeader } from '../ui/page-header';
import { Pagination } from '../ui/pagination';
import { ResourceView } from '../ui/resource-view';
import { Select } from '../ui/select';

const AUDIT_PAGE_SIZE = 25;

function Details({ entry }: { entry: AuditEntry }) {
  const { dict } = useI18n();
  const copy = dict.audit;
  const lines = auditDetailLines(entry.details);
  if (lines.length === 0) return <span className="text-muted-foreground">{copy.noDetails}</span>;
  const extra: Record<string, string | undefined> = copy.extra;
  const fields: Record<string, string | undefined> = copy.fields;
  // Values the API stores as codes, in words; an unknown code is shown as it is.
  const words: Record<string, Record<string, string | undefined> | undefined> = {
    status: dict.status,
    role: dict.roles,
    unit: dict.units,
  };
  const show = (key: string, value: string | number | boolean | null | undefined): string => {
    if (value === null || value === undefined || value === '') return dict.common.noValue;
    if (typeof value === 'boolean') return value ? dict.common.yes : dict.common.no;
    return words[key]?.[String(value)] ?? String(value);
  };
  return (
    <ul className="flex flex-col gap-0.5 text-sm">
      {lines.map((line) => (
        <li
          key={`${line.change ? 'c' : 'x'}-${line.key}`}
          className="break-words [overflow-wrap:anywhere]"
        >
          <span className="text-muted-foreground">
            {(line.change ? fields[line.key] : extra[line.key]) ?? line.key}
          </span>
          :{' '}
          {line.change ? (
            <>
              <span>{show(line.key, line.from)}</span> {copy.arrow}{' '}
              <span className="font-medium">{show(line.key, line.to)}</span>
            </>
          ) : (
            <span>{show(line.key, line.to)}</span>
          )}
        </li>
      ))}
    </ul>
  );
}

/** Append-only audit log: newest first, filter by object type and action, details as "field: from → to". */
export function AuditView() {
  const entityLabelId = useId();
  const actionLabelId = useId();
  const { dict } = useI18n();
  const copy = dict.audit;
  const { params, replace, hrefWith } = useUrlParams();

  const entity = parseChoice(params.get('entity_type'), AUDIT_ENTITY_TYPES);
  const action = parseChoice(params.get('action'), AUDIT_ACTIONS);
  const entityIdRaw = params.get('entity_id');
  const entityId = entityIdRaw !== null && /^[\w.-]{1,64}$/.test(entityIdRaw) ? entityIdRaw : null;
  const page = parsePageParam(params.get('page'));

  const query = new URLSearchParams({ page: String(page), page_size: String(AUDIT_PAGE_SIZE) });
  if (entity !== null) query.set('entity_type', entity);
  if (action !== null) query.set('action', action);
  if (entityId !== null) query.set('entity_id', entityId);

  const resource = useApiResource<AuditPage>(`/admin/audit?${query.toString()}`);
  const actionOptions = AUDIT_ACTIONS.filter(
    (item) => entity === null || item.startsWith(`${entity}.`),
  );
  const actionLabels: Record<string, string | undefined> = copy.actions;

  const columns: Array<Column<AuditEntry>> = [
    {
      id: 'when',
      header: copy.columns.when,
      primary: true,
      nowrap: true,
      cell: (entry) => <time dateTime={entry.created_at}>{formatDateTime(entry.created_at)}</time>,
    },
    {
      id: 'actor',
      header: copy.columns.actor,
      cell: (entry) => (
        <>
          {dict.roles[entry.actor_role]}
          {entry.actor_user_id === null ? (
            <span className="block text-sm text-muted-foreground">{copy.system}</span>
          ) : null}
        </>
      ),
    },
    {
      id: 'action',
      header: copy.columns.action,
      cell: (entry) =>
        actionLabels[entry.action] ?? <span className="font-mono">{entry.action}</span>,
    },
    {
      id: 'entity',
      header: copy.columns.entity,
      cell: (entry) => {
        const labels: Record<string, string | undefined> = copy.entities;
        return (
          <>
            {labels[entry.entity_type] ?? entry.entity_type}
            <Link
              href={hrefWith({ entity_type: entry.entity_type, entity_id: entry.entity_id })}
              replace
              className="block font-mono text-xs text-muted-foreground underline-offset-2 hover:underline"
              title={entry.entity_id}
            >
              {entry.entity_id.length > 13 ? `${entry.entity_id.slice(0, 8)}…` : entry.entity_id}
            </Link>
          </>
        );
      },
    },
    { id: 'details', header: copy.columns.details, cell: (entry) => <Details entry={entry} /> },
  ];

  const filtered = entity !== null || action !== null || entityId !== null;

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title={copy.title} />

      <FilterSheet
        active={(entity === null ? 0 : 1) + (action === null ? 0 : 1)}
        onReset={() => replace({ entity_type: null, action: null })}
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="flex min-w-0 flex-col gap-1 text-sm font-medium">
            <span id={entityLabelId}>{copy.entityFilter}</span>
            <Select
              onPage
              labelledBy={entityLabelId}
              value={entity ?? ''}
              testId="audit-entity-filter"
              onChange={(next) => replace({ entity_type: next, action: null })}
              placeholder={copy.allEntities}
              options={AUDIT_ENTITY_TYPES.map((item: AuditEntityType) => ({
                value: item,
                label: copy.entities[item],
              }))}
            />
          </div>
          <div className="flex min-w-0 flex-col gap-1 text-sm font-medium">
            <span id={actionLabelId}>{copy.actionFilter}</span>
            <Select
              onPage
              labelledBy={actionLabelId}
              value={action ?? ''}
              testId="audit-action-filter"
              onChange={(next) => replace({ action: next })}
              placeholder={copy.allActions}
              options={actionOptions.map((item: AuditAction) => ({
                value: item,
                label: copy.actions[item],
              }))}
            />
          </div>
        </div>
      </FilterSheet>
      {entityId === null ? null : (
        <p className="flex flex-wrap items-center gap-2 text-sm">
          <span className="font-mono break-all">
            {formatMessage(copy.entityIdFilter, { id: entityId })}
          </span>
          <Link
            href={hrefWith({ entity_id: null })}
            replace
            className="font-medium underline underline-offset-2"
          >
            {copy.clearEntityId}
          </Link>
        </p>
      )}

      <ResourceView resource={resource} loadingLabel={copy.loading}>
        {(data) => (
          <div className="flex flex-col gap-4">
            {data.items.length === 0 ? (
              <EmptyState title={filtered ? copy.emptyFiltered : copy.empty} />
            ) : (
              <div className="flex flex-col gap-4">
                <p className="text-sm text-muted-foreground tabular">
                  {formatMessage(dict.common.total, { count: formatCount(data.total) })}
                </p>
                <DataTable
                  caption={copy.table}
                  columns={columns}
                  rows={data.items}
                  rowKey={(entry) => entry.id}
                  rowTestId="audit-row"
                />
              </div>
            )}
            <Pagination
              page={page}
              totalPages={data.total_pages}
              hrefFor={(target) => hrefWith({ page: target > 1 ? String(target) : null })}
            />
          </div>
        )}
      </ResourceView>
    </div>
  );
}
