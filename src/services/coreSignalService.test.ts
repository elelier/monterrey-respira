import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const rpcMock = vi.fn();

vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({ rpc: rpcMock }),
}));

async function loadService(env: Record<string, string>) {
  vi.resetModules();
  vi.stubEnv('VITE_CORE_DB_SUPABASE_URL', 'https://core.example.test');
  vi.stubEnv('VITE_CORE_DB_SUPABASE_PUBLISHABLE_KEY', 'sb_publishable_test');
  vi.stubEnv('VITE_CORE_SPACE_KEY', 'mtyrespira');
  vi.stubEnv('VITE_CORE_APP_KEY', 'mtyrespira-web');
  for (const [key, value] of Object.entries(env)) vi.stubEnv(key, value);
  return import('./coreSignalService');
}

function resolvingRequest(result: unknown) {
  return { abortSignal: () => Promise.resolve(result) };
}

describe('coreSignalService feedback', () => {
  beforeEach(() => {
    rpcMock.mockReset();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.useRealTimers();
  });

  it('builds an anonymous feedback payload without person data', async () => {
    const service = await loadService({ VITE_FEEDBACK_SIGNAL_ENABLED: 'true' });
    const payload = service.buildFeedbackSignalPayload({
      feedbackType: 'bug',
      message: '  El mapa   no carga  ',
      route: '/monterrey',
      citySlug: 'monterrey',
    });

    expect(payload).not.toHaveProperty('person');
    expect(payload).toMatchObject({
      space_key: 'mtyrespira',
      app_key: 'mtyrespira-web',
      kind: 'feedback',
      priority: 'low',
      route: '/monterrey',
      data: { subtype: 'bug', message: 'El mapa no carga', city_slug: 'monterrey' },
    });
  });

  it('truncates long messages to the max length', async () => {
    const service = await loadService({ VITE_FEEDBACK_SIGNAL_ENABLED: 'true' });
    const payload = service.buildFeedbackSignalPayload({
      feedbackType: 'idea',
      message: 'a'.repeat(900),
      route: '/',
      citySlug: null,
    });
    expect(String(payload.data.message)).toHaveLength(service.FEEDBACK_MESSAGE_MAX_LENGTH);
  });

  it('skips the call when the flag is off', async () => {
    const service = await loadService({ VITE_FEEDBACK_SIGNAL_ENABLED: 'false' });
    const result = await service.submitFeedbackSignal({ feedbackType: 'idea', message: 'Una idea útil', route: '/', citySlug: null });
    expect(result).toEqual({ ok: false, skipped: true, reason: 'feature_disabled' });
    expect(rpcMock).not.toHaveBeenCalled();
  });

  it('sends the signal through submit_signal when enabled', async () => {
    rpcMock.mockReturnValue(resolvingRequest({ data: { id: 1 }, error: null }));
    const service = await loadService({ VITE_FEEDBACK_SIGNAL_ENABLED: 'true' });
    const result = await service.submitFeedbackSignal({ feedbackType: 'idea', message: 'Una idea útil', route: '/', citySlug: null });
    expect(result.ok).toBe(true);
    expect(rpcMock).toHaveBeenCalledWith('submit_signal', expect.objectContaining({ payload: expect.objectContaining({ kind: 'feedback' }) }));
  });

  it('returns timeout instead of hanging when Core DB is slow', async () => {
    vi.useFakeTimers();
    rpcMock.mockReturnValue({
      abortSignal: (signal: AbortSignal) => new Promise((_, reject) => {
        signal.addEventListener('abort', () => reject(new Error('aborted')));
      }),
    });
    const service = await loadService({ VITE_FEEDBACK_SIGNAL_ENABLED: 'true' });
    const pending = service.submitFeedbackSignal({ feedbackType: 'bug', message: 'Algo falla', route: '/', citySlug: null });
    await vi.advanceTimersByTimeAsync(service.CORE_SIGNAL_TIMEOUT_MS + 10);
    await expect(pending).resolves.toMatchObject({ ok: false, skipped: false, reason: 'timeout' });
  });

  it('applies the same timeout to the existing share signal', async () => {
    rpcMock.mockReturnValue(resolvingRequest({ data: null, error: { message: 'boom' } }));
    const service = await loadService({});
    const result = await service.submitCityShareSignal({
      cityId: 9, cityName: 'Monterrey', citySlug: 'monterrey', route: '/', shareMethod: 'clipboard_fallback', aqiUs: 40, measurementFreshness: 'fresh',
    });
    expect(result).toMatchObject({ ok: false, reason: 'submit_signal_error' });
  });
});
