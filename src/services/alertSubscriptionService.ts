import { getSupabaseClient } from './apiService';

/** Formulario de alertas por correo (#61). Apagado salvo VITE_ALERTS_SUBSCRIBE_ENABLED='true'. */
const ALERTS_SUBSCRIBE_ENABLED = import.meta.env.VITE_ALERTS_SUBSCRIBE_ENABLED === 'true';

/**
 * Versión del texto de consentimiento que se guarda con cada suscripción.
 * - alertas-v1: "Acepto que MonterreyRespira guarde mi correo y municipios solo para enviarme
 *   alertas de calidad del aire. Puedo darme de baja en un clic desde cualquier correo."
 * - alertas-v2: "Acepto que guarden mi correo solo para enviarme estas alertas."
 */
export const ALERTS_CONSENT_TEXT_VERSION = 'alertas-v2';
export const ALERTS_RPC_TIMEOUT_MS = 5000;

export type AlertRpcReason =
  | 'consent_required'
  | 'invalid_email'
  | 'invalid_city'
  | 'invalid_consent_version'
  | 'rate_limited'
  | 'invalid_token'
  | 'expired'
  | 'unsubscribed'
  | 'disabled'
  | 'network_error'
  | 'timeout';

export interface AlertRpcResult {
  ok: boolean;
  status?: string;
  reason?: AlertRpcReason;
  cityName?: string;
}

export function isAlertsSubscribeEnabled() {
  return ALERTS_SUBSCRIBE_ENABLED;
}

const EMAIL_PATTERN = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export function isValidAlertEmail(email: string) {
  const normalized = email.trim();
  return normalized.length >= 6 && normalized.length <= 254 && EMAIL_PATTERN.test(normalized);
}

async function callAlertRpc(fn: string, args: Record<string, unknown>): Promise<AlertRpcResult> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), ALERTS_RPC_TIMEOUT_MS);

  try {
    const { data, error } = await getSupabaseClient().rpc(fn, args).abortSignal(controller.signal);

    if (controller.signal.aborted) {
      return { ok: false, reason: 'timeout' };
    }

    if (error || !data || typeof data !== 'object') {
      return { ok: false, reason: 'network_error' };
    }

    const result = data as { ok?: boolean; status?: string; reason?: AlertRpcReason; city_name?: string };
    return {
      ok: result.ok === true,
      status: result.status,
      reason: result.reason,
      cityName: result.city_name,
    };
  } catch {
    return { ok: false, reason: controller.signal.aborted ? 'timeout' : 'network_error' };
  } finally {
    clearTimeout(timeoutId);
  }
}

export function subscribeToAlerts(email: string, cityIds: readonly number[], consent: boolean) {
  if (!ALERTS_SUBSCRIBE_ENABLED) {
    return Promise.resolve<AlertRpcResult>({ ok: false, reason: 'disabled' });
  }

  return callAlertRpc('subscribe_air_quality_alerts_cities', {
    p_email: email.trim(),
    p_city_ids: cityIds,
    p_consent: consent,
    p_consent_version: ALERTS_CONSENT_TEXT_VERSION,
  });
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isValidAlertToken(token: string | null): token is string {
  return Boolean(token && UUID_PATTERN.test(token));
}

const MAX_TOKENS_PER_LINK = 50;

/** Un enlace trae un token por municipio, separados por punto. Vacío si alguno no es válido. */
export function parseAlertTokens(raw: string | null): string[] {
  const tokens = [...new Set((raw ?? '').split('.'))];
  return tokens.length <= MAX_TOKENS_PER_LINK && tokens.every(isValidAlertToken) ? tokens : [];
}

export function confirmAlerts(token: string) {
  return callAlertRpc('confirm_air_quality_alerts', { p_token: token });
}

export function unsubscribeFromAlerts(token: string) {
  return callAlertRpc('unsubscribe_air_quality_alerts', { p_token: token });
}
