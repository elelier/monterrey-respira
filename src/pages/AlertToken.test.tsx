import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const confirmAlerts = vi.fn();
const unsubscribeFromAlerts = vi.fn();

vi.mock('../components/Layout', () => ({ default: ({ children }: { children: React.ReactNode }) => <div>{children}</div> }));
vi.mock('../services/alertSubscriptionService', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../services/alertSubscriptionService')>();
  return {
    ...actual,
    confirmAlerts: (...a: unknown[]) => confirmAlerts(...a),
    unsubscribeFromAlerts: (...a: unknown[]) => unsubscribeFromAlerts(...a),
  };
});

import AlertTokenPage from './AlertToken';

const TOKEN = '00000000-0000-4000-8000-000000000000';
const renderAt = (mode: 'confirm' | 'unsubscribe', query: string) =>
  render(<MemoryRouter initialEntries={[`/alertas/x${query}`]}><AlertTokenPage mode={mode} /></MemoryRouter>);

describe('AlertTokenPage', () => {
  beforeEach(() => {
    confirmAlerts.mockReset();
    unsubscribeFromAlerts.mockReset();
  });

  it('unsubscribes in one click when the page opens', async () => {
    unsubscribeFromAlerts.mockResolvedValue({ ok: true, status: 'unsubscribed', cityName: 'Monterrey' });
    renderAt('unsubscribe', `?token=${TOKEN}`);
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('ya no te enviaremos alertas de Monterrey'));
    expect(unsubscribeFromAlerts).toHaveBeenCalledTimes(1);
  });

  it('requires a click to confirm so mail scanners cannot confirm alone', async () => {
    confirmAlerts.mockResolvedValue({ ok: true, status: 'active', cityName: 'San Pedro Garza Garcia' });
    renderAt('confirm', `?token=${TOKEN}`);
    expect(confirmAlerts).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Activar mis alertas' }));
    await waitFor(() => expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Tus alertas están activas'));
    expect(screen.getByRole('status')).toHaveTextContent('en San Pedro Garza García empeore');
    expect(screen.getByRole('link', { name: 'Ver cómo está el aire ahora' })).toHaveAttribute('href', '/?city=san-pedro-garza-garcia');
    await waitFor(() => expect(screen.getByRole('heading', { level: 1 })).toHaveFocus());
    expect(confirmAlerts).toHaveBeenCalledWith(TOKEN);
  });

  it('rejects malformed tokens without calling the database', () => {
    renderAt('unsubscribe', '?token=abc');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('no es válido');
    expect(unsubscribeFromAlerts).not.toHaveBeenCalled();
  });

  it('explains expired links', async () => {
    confirmAlerts.mockResolvedValue({ ok: false, reason: 'expired' });
    renderAt('confirm', `?token=${TOKEN}`);
    fireEvent.click(screen.getByRole('button', { name: 'Activar mis alertas' }));
    await waitFor(() => expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('caducó'));
    expect(screen.getByRole('link', { name: 'Suscribirme otra vez' })).toHaveAttribute('href', '/#alertas-titulo');
  });
});

describe('AlertTokenPage token hygiene', () => {
  it('removes the token from the address bar after reading it', async () => {
    unsubscribeFromAlerts.mockResolvedValue({ ok: true, status: 'unsubscribed' });
    window.history.replaceState(null, '', `/alertas/baja?token=${TOKEN}`);
    renderAt('unsubscribe', `?token=${TOKEN}`);
    await waitFor(() => expect(window.location.search).toBe(''));
    expect(unsubscribeFromAlerts).toHaveBeenCalledWith(TOKEN);
  });
});

describe('AlertTokenPage retry', () => {
  it('lets the person retry a failed unsubscribe with the token kept in memory', async () => {
    unsubscribeFromAlerts
      .mockResolvedValueOnce({ ok: false, reason: 'timeout' })
      .mockResolvedValueOnce({ ok: true, status: 'unsubscribed' });
    window.history.replaceState(null, '', `/alertas/baja?token=${TOKEN}`);
    renderAt('unsubscribe', `?token=${TOKEN}`);
    await waitFor(() => expect(screen.getByRole('alert')).toBeInTheDocument());
    expect(window.location.search).toBe('');
    fireEvent.click(screen.getByRole('button', { name: 'Intentar de nuevo' }));
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('ya no te enviaremos alertas'));
    expect(unsubscribeFromAlerts).toHaveBeenLastCalledWith(TOKEN);
  });

  it('does not offer retry for invalid tokens', async () => {
    confirmAlerts.mockResolvedValue({ ok: false, reason: 'invalid_token' });
    renderAt('confirm', `?token=${TOKEN}`);
    fireEvent.click(screen.getByRole('button', { name: 'Activar mis alertas' }));
    await waitFor(() => expect(screen.getByRole('alert')).toBeInTheDocument());
    expect(screen.queryByRole('button', { name: 'Intentar de nuevo' })).not.toBeInTheDocument();
  });
});

describe('AlertTokenPage several cities', () => {
  const OTHER = '00000000-0000-4000-8000-000000000001';

  it('activates every city in the link with one click', async () => {
    confirmAlerts.mockReset().mockImplementation((token: string) =>
      Promise.resolve({ ok: true, status: 'active', cityName: token === TOKEN ? 'Garcia' : 'Monterrey' }));
    renderAt('confirm', `?token=${TOKEN}.${OTHER}`);
    fireEvent.click(screen.getByRole('button', { name: 'Activar mis alertas' }));
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('el aire en García y Monterrey empeore'));
    expect(confirmAlerts.mock.calls).toEqual([[TOKEN], [OTHER]]);
  });

  it('says so when only some cities could be activated, and offers retry on network errors', async () => {
    confirmAlerts.mockReset()
      .mockResolvedValueOnce({ ok: true, status: 'active', cityName: 'Garcia' })
      .mockResolvedValueOnce({ ok: false, reason: 'timeout' })
      .mockResolvedValueOnce({ ok: true, status: 'already_active', cityName: 'Garcia' })
      .mockResolvedValueOnce({ ok: false, reason: 'unsubscribed' });
    renderAt('confirm', `?token=${TOKEN}.${OTHER}`);
    fireEvent.click(screen.getByRole('button', { name: 'Activar mis alertas' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Intentar de nuevo' }));
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('ya no estaban disponibles'));
  });
});
