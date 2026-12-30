import { afterEach, describe, expect, it, vi } from 'vitest';

const rpcMock = vi.fn();

vi.mock('./apiService', () => ({
  getSupabaseClient: () => ({ rpc: rpcMock }),
}));

async function load(enabled: boolean) {
  vi.resetModules();
  vi.stubEnv('VITE_ALERTS_SUBSCRIBE_ENABLED', enabled ? 'true' : 'false');
  return import('./alertSubscriptionService');
}

const resolves = (data: unknown, error: unknown = null) => ({ abortSignal: () => Promise.resolve({ data, error }) });

describe('alertSubscriptionService', () => {
  afterEach(() => {
    rpcMock.mockReset();
    vi.unstubAllEnvs();
    vi.useRealTimers();
  });

  it('does nothing when the flag is off', async () => {
    const service = await load(false);
    expect(await service.subscribeToAlerts('el@example.com', [9], true)).toEqual({ ok: false, reason: 'disabled' });
    expect(rpcMock).not.toHaveBeenCalled();
  });

  it('sends trimmed email, city, consent and text version', async () => {
    rpcMock.mockReturnValue(resolves({ ok: true, status: 'check_email' }));
    const service = await load(true);
    const result = await service.subscribeToAlerts('  el@example.com ', [9, 12], true);
    expect(result).toMatchObject({ ok: true, status: 'check_email' });
    expect(rpcMock).toHaveBeenCalledWith('subscribe_air_quality_alerts_cities', {
      p_email: 'el@example.com',
      p_city_ids: [9, 12],
      p_consent: true,
      p_consent_version: service.ALERTS_CONSENT_TEXT_VERSION,
    });
  });

  it('maps RPC reasons and city names', async () => {
    rpcMock.mockReturnValue(resolves({ ok: true, status: 'unsubscribed', city_name: 'Monterrey' }));
    const service = await load(true);
    expect(await service.unsubscribeFromAlerts('00000000-0000-4000-8000-000000000000')).toMatchObject({ ok: true, cityName: 'Monterrey' });
  });

  it('returns network_error instead of throwing', async () => {
    rpcMock.mockReturnValue(resolves(null, { message: 'boom' }));
    const service = await load(true);
    expect(await service.confirmAlerts('00000000-0000-4000-8000-000000000000')).toEqual({ ok: false, reason: 'network_error' });
  });

  it('times out slow calls', async () => {
    vi.useFakeTimers();
    rpcMock.mockReturnValue({
      abortSignal: (signal: AbortSignal) => new Promise((_, reject) => signal.addEventListener('abort', () => reject(new Error('aborted')))),
    });
    const service = await load(true);
    const pending = service.subscribeToAlerts('el@example.com', [9], true);
    await vi.advanceTimersByTimeAsync(service.ALERTS_RPC_TIMEOUT_MS + 10);
    await expect(pending).resolves.toEqual({ ok: false, reason: 'timeout' });
  });

  it('validates emails and tokens', async () => {
    const service = await load(true);
    expect(service.isValidAlertEmail('el@example.com')).toBe(true);
    expect(service.isValidAlertEmail('el@example')).toBe(false);
    expect(service.isValidAlertToken('not-a-token')).toBe(false);
    expect(service.isValidAlertToken('00000000-0000-4000-8000-000000000000')).toBe(true);
  });

  it('reads one token per city and rejects the whole link if any is malformed', async () => {
    const service = await load(true);
    const a = '00000000-0000-4000-8000-000000000001';
    const b = '00000000-0000-4000-8000-000000000002';
    expect(service.parseAlertTokens(`${a}.${b}.${a}`)).toEqual([a, b]);
    expect(service.parseAlertTokens(`${a}.x`)).toEqual([]);
    expect(service.parseAlertTokens(null)).toEqual([]);
  });
});
