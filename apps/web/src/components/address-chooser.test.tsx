import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LocaleProvider } from '@/i18n/context';
import type { Address } from '@/lib/address/address';
import { SaveAddressPrompt, useSavedAddresses } from './address-chooser';

const session = vi.hoisted(() => ({
  status: 'authenticated' as 'authenticated' | 'anonymous',
  apiFetch: vi.fn<(path: string, init?: RequestInit) => Promise<Response>>(),
}));
vi.mock('@/lib/session', () => ({ useSession: () => session }));

const HOME: Address = {
  lat: 41.311081,
  lon: 69.240562,
  street: 'Amir Temur ko‘chasi',
  house: '15',
  apartment: '',
  entrance: '',
  floor: '',
  landmark: '',
};

beforeEach(() => {
  session.status = 'authenticated';
  session.apiFetch.mockReset();
});

describe('useSavedAddresses', () => {
  it('stays unknown when the list cannot be loaded: "none" would be a guess', async () => {
    session.apiFetch.mockResolvedValue(new Response(null, { status: 503 }));
    const { result } = renderHook(() => useSavedAddresses());
    await waitFor(() => expect(session.apiFetch).toHaveBeenCalled());
    await act(() => result.current.reload());
    expect(result.current.items).toBeNull();
  });

  it('is empty for a visitor without an account', async () => {
    session.status = 'anonymous';
    const { result } = renderHook(() => useSavedAddresses());
    await waitFor(() => expect(result.current.items).toEqual([]));
  });
});

describe('SaveAddressPrompt', () => {
  it('leaves the default to the server, which makes the first address the default itself', async () => {
    session.apiFetch.mockResolvedValue(Response.json({ id: 'a1' }, { status: 201 }));
    const onSaved = vi.fn();
    render(
      <LocaleProvider locale="uz">
        <SaveAddressPrompt address={HOME} saved={[]} onSaved={onSaved} />
      </LocaleProvider>,
    );
    fireEvent.click(screen.getByTestId('save-address-prompt'));
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    const body = JSON.parse(String(session.apiFetch.mock.calls[0]?.[1]?.body));
    expect(body).toMatchObject({ street: 'Amir Temur ko‘chasi' });
    expect(body).not.toHaveProperty('is_default');
  });
});
