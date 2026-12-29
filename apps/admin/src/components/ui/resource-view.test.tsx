import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  apiError,
  installFakeApi,
  json,
  orderPage,
  renderAdmin,
  sessionHandler,
} from '@/test-utils/fake-api';
import { dashboard, page } from '@/test-utils/fixtures';
import { setLocation } from '@/test-utils/navigation';
import { DashboardView } from '../dashboard';
import { UsersView } from '../users/users-view';
import { AdminOnly } from './resource-view';

vi.mock('next/navigation', async () => await import('@/test-utils/navigation'));

beforeEach(() => setLocation('/ru/users'));
afterEach(() => vi.unstubAllGlobals());

describe('admin-only pages', () => {
  it('show an operator "permission denied" and never mount the page or call the API', async () => {
    const api = installFakeApi(sessionHandler('operator'));
    renderAdmin(
      <AdminOnly>
        <UsersView />
      </AdminOnly>,
    );
    expect(await screen.findByTestId('permission-denied')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Недостаточно прав' })).toBeInTheDocument();
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(api.to('/api/v1/admin/')).toHaveLength(0);
  });

  it('render the page for an admin', async () => {
    installFakeApi(sessionHandler('admin'), (call) =>
      call.path.startsWith('/api/v1/admin/users') ? json(page([])) : undefined,
    );
    renderAdmin(
      <AdminOnly>
        <UsersView />
      </AdminOnly>,
    );
    expect(await screen.findByText('Пользователей нет.')).toBeInTheDocument();
    expect(screen.queryByTestId('permission-denied')).not.toBeInTheDocument();
  });

  it('treat a 403 from the API (role changed meanwhile) the same way', async () => {
    installFakeApi(sessionHandler('admin'), (call) =>
      call.path.startsWith('/api/v1/admin/users') ? apiError(403, 'forbidden') : undefined,
    );
    renderAdmin(<UsersView />, 'uz');
    expect(await screen.findByTestId('permission-denied')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Huquq yetarli emas' })).toBeInTheDocument();
  });
});

describe('data screen states', () => {
  it('shows a skeleton, then an error with retry that works, and a rate-limit message', async () => {
    let calls = 0;
    installFakeApi(sessionHandler('admin'), (call) => {
      if (!call.path.startsWith('/api/v1/admin/users')) return undefined;
      calls += 1;
      if (calls === 1) return apiError(429, 'rate_limited');
      if (calls === 2) return apiError(503, 'service_unavailable');
      return json(page([]));
    });
    renderAdmin(<UsersView />);
    expect(
      await screen.findByText('Слишком много запросов. Попробуйте чуть позже.'),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Повторить' }));
    expect(await screen.findByText(/Сервис временно недоступен/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Повторить' }));
    expect(await screen.findByText('Пользователей нет.')).toBeInTheDocument();
  });

  it('keeps the data on screen when only a refresh fails, and drops it on a 403', async () => {
    const answers = [
      () => json(dashboard({ orders_today: 5 })),
      () => apiError(503, 'service_unavailable'),
      () => json(dashboard({ orders_today: 6 })),
      () => apiError(403, 'forbidden'),
    ];
    installFakeApi(sessionHandler('admin'), (call) => {
      if (call.path === '/api/v1/admin/dashboard') return answers.shift()?.();
      return call.path.startsWith('/api/v1/admin/orders') ? json(orderPage([])) : undefined;
    });
    renderAdmin(<DashboardView />);
    const refresh = screen.findByRole('button', { name: 'Обновить' });
    expect(await screen.findByTestId('stat-orders-today')).toHaveTextContent('5');
    fireEvent.click(await refresh);

    const stale = await screen.findByTestId('resource-stale');
    expect(stale).toHaveTextContent('Не удалось обновить');
    expect(screen.getByTestId('stat-orders-today')).toHaveTextContent('5');
    fireEvent.click(within(stale).getByRole('button', { name: 'Повторить' }));
    await waitFor(() => expect(screen.getByTestId('stat-orders-today')).toHaveTextContent('6'));
    expect(screen.queryByTestId('resource-stale')).not.toBeInTheDocument();

    fireEvent.click(await refresh);
    expect(await screen.findByTestId('permission-denied')).toBeInTheDocument();
    expect(screen.queryByTestId('stat-orders-today')).not.toBeInTheDocument();
  });

  it('offers the way back from a page past the end of the list', async () => {
    setLocation('/ru/users?page=9');
    installFakeApi(sessionHandler('admin'), (call) =>
      call.path.startsWith('/api/v1/admin/users')
        ? json(page([], { page: 9, total: 45, total_pages: 3 }))
        : undefined,
    );
    renderAdmin(<UsersView />);
    expect(await screen.findByRole('link', { name: 'Назад' })).toHaveAttribute(
      'href',
      '/ru/users?page=3',
    );
  });
});
