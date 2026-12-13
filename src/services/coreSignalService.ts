import { createClient, SupabaseClient } from '@supabase/supabase-js';
import {
  DistanceBucket,
  MTYRESPIRA_COVERAGE_AREA,
} from '../utils/coverageUtils';
import { MeasurementFreshness } from '../types';

const CORE_DB_SUPABASE_URL = import.meta.env.VITE_CORE_DB_SUPABASE_URL;
const CORE_DB_SUPABASE_PUBLISHABLE_KEY = import.meta.env.VITE_CORE_DB_SUPABASE_PUBLISHABLE_KEY;
const CORE_SPACE_KEY = import.meta.env.VITE_CORE_SPACE_KEY;
const CORE_APP_KEY = import.meta.env.VITE_CORE_APP_KEY;

const FEEDBACK_SIGNAL_ENABLED = import.meta.env.VITE_FEEDBACK_SIGNAL_ENABLED === 'true';

const OUT_OF_COVERAGE_SIGNAL_KIND = 'out_of_coverage_geolocation';
const CITY_SHARE_SIGNAL_KIND = 'city_share';
const FEEDBACK_SIGNAL_KIND = 'feedback';

/** Tiempo máximo de espera para cualquier señal; nunca debe bloquear la página. */
export const CORE_SIGNAL_TIMEOUT_MS = 3000;
export const FEEDBACK_MESSAGE_MAX_LENGTH = 500;
export const FEEDBACK_MESSAGE_MIN_LENGTH = 5;

let coreDbClient: SupabaseClient | null = null;

function getCoreDbClient() {
  if (!CORE_DB_SUPABASE_URL || !CORE_DB_SUPABASE_PUBLISHABLE_KEY) {
    return null;
  }

  if (!coreDbClient) {
    coreDbClient = createClient(CORE_DB_SUPABASE_URL, CORE_DB_SUPABASE_PUBLISHABLE_KEY);
  }

  return coreDbClient;
}

function hasCoreSignalKeys() {
  return Boolean(CORE_SPACE_KEY && CORE_APP_KEY);
}

function getOptionalBrowserLanguage() {
  return typeof navigator !== 'undefined' ? navigator.language : undefined;
}

function getOptionalTimezone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    return undefined;
  }
}

function addBrowserContext(data: Record<string, string | number | null>) {
  const browserLanguage = getOptionalBrowserLanguage();
  const timezone = getOptionalTimezone();

  if (browserLanguage) {
    data.browser_language = browserLanguage;
  }

  if (timezone) {
    data.timezone = timezone;
  }

  return data;
}

export type CoreSignalResult =
  | { ok: true; skipped: false; data: unknown }
  | { ok: false; skipped: true; reason: 'core_db_config_missing' | 'feature_disabled' | 'invalid_input' }
  | { ok: false; skipped: false; reason: 'submit_signal_error' | 'timeout'; error?: unknown };

async function submitCoreSignal(payload: Record<string, unknown>): Promise<CoreSignalResult> {
  const supabase = getCoreDbClient();

  if (!supabase || !hasCoreSignalKeys()) {
    return { ok: false, skipped: true, reason: 'core_db_config_missing' };
  }

  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timeoutId = setTimeout(() => controller?.abort(), CORE_SIGNAL_TIMEOUT_MS);

  try {
    const request = supabase.rpc('submit_signal', { payload });
    const { data, error } = controller ? await request.abortSignal(controller.signal) : await request;

    if (controller?.signal.aborted) {
      return { ok: false, skipped: false, reason: 'timeout' };
    }

    if (error) {
      return { ok: false, skipped: false, reason: 'submit_signal_error', error };
    }

    return { ok: true, skipped: false, data };
  } catch (error) {
    return {
      ok: false,
      skipped: false,
      reason: controller?.signal.aborted ? 'timeout' : 'submit_signal_error',
      error,
    };
  } finally {
    clearTimeout(timeoutId);
  }
}

export interface OutOfCoverageDemandSignalInput {
  nearestSupportedCity: string;
  roundedDistanceKm: number;
  distanceBucket: DistanceBucket;
}

export function buildOutOfCoverageDemandSignalPayload({
  nearestSupportedCity,
  roundedDistanceKm,
  distanceBucket,
}: OutOfCoverageDemandSignalInput) {
  const data = addBrowserContext({
    nearest_supported_city: nearestSupportedCity,
    distance_to_nearest_km: roundedDistanceKm,
    distance_bucket: distanceBucket,
    coverage_area: MTYRESPIRA_COVERAGE_AREA,
  });

  return {
    space_key: CORE_SPACE_KEY,
    app_key: CORE_APP_KEY,
    kind: OUT_OF_COVERAGE_SIGNAL_KIND,
    title: 'Out-of-coverage geolocation demand',
    summary: 'User geolocation was outside the MtyRespira supported area.',
    priority: 'low',
    data,
  };
}

export function submitOutOfCoverageDemandSignal(input: OutOfCoverageDemandSignalInput) {
  return submitCoreSignal(buildOutOfCoverageDemandSignalPayload(input));
}

export type CityShareMethod = 'native_share' | 'clipboard_fallback';

export interface CityShareSignalInput {
  cityId: number;
  cityName: string;
  citySlug: string;
  route: string;
  shareMethod: CityShareMethod;
  aqiUs: number | null;
  measurementFreshness: MeasurementFreshness;
}

export function buildCityShareSignalPayload({
  cityId,
  cityName,
  citySlug,
  route,
  shareMethod,
  aqiUs,
  measurementFreshness,
}: CityShareSignalInput) {
  const data = addBrowserContext({
    city_id: cityId,
    city_name: cityName,
    city_slug: citySlug,
    route,
    share_method: shareMethod,
    aqi_us: aqiUs,
    measurement_freshness: measurementFreshness,
  });

  return {
    space_key: CORE_SPACE_KEY,
    app_key: CORE_APP_KEY,
    kind: CITY_SHARE_SIGNAL_KIND,
    title: 'City deep link shared',
    summary: 'User shared a MtyRespira city deep link.',
    priority: 'low',
    data,
  };
}

export function submitCityShareSignal(input: CityShareSignalInput) {
  return submitCoreSignal(buildCityShareSignalPayload(input));
}

export type FeedbackType = 'idea' | 'bug';

export interface FeedbackSignalInput {
  feedbackType: FeedbackType;
  message: string;
  route: string;
  citySlug: string | null;
}

export function isFeedbackSignalEnabled() {
  return FEEDBACK_SIGNAL_ENABLED;
}

export function normalizeFeedbackMessage(message: string) {
  return message.replace(/\s+/g, ' ').trim().slice(0, FEEDBACK_MESSAGE_MAX_LENGTH);
}

export function buildFeedbackSignalPayload({ feedbackType, message, route, citySlug }: FeedbackSignalInput) {
  const data = addBrowserContext({
    subtype: feedbackType,
    message: normalizeFeedbackMessage(message),
    route,
    city_slug: citySlug,
  });

  // Señal anónima: sin `person`, de acuerdo con el contrato signal-submit v1.1.
  return {
    space_key: CORE_SPACE_KEY,
    app_key: CORE_APP_KEY,
    kind: FEEDBACK_SIGNAL_KIND,
    title: feedbackType === 'bug' ? 'Reporte de falla' : 'Idea de producto',
    summary: feedbackType === 'bug'
      ? 'Persona anónima reportó una falla en MtyRespira.'
      : 'Persona anónima compartió una idea para MtyRespira.',
    priority: 'low',
    route,
    action_label: '¿Ideas o fallas?',
    data,
  };
}

export async function submitFeedbackSignal(input: FeedbackSignalInput): Promise<CoreSignalResult> {
  if (!FEEDBACK_SIGNAL_ENABLED) {
    return { ok: false, skipped: true, reason: 'feature_disabled' };
  }

  if (normalizeFeedbackMessage(input.message).length < FEEDBACK_MESSAGE_MIN_LENGTH) {
    return { ok: false, skipped: true, reason: 'invalid_input' };
  }

  return submitCoreSignal(buildFeedbackSignalPayload(input));
}

const WAITLIST_SIGNAL_KIND = 'waitlist';

export interface AlertWaitlistSignalInput {
  cityId: number;
  citySlug: string;
  route: string;
}

/**
 * Señal `waitlist` para alertas por correo (#61). Sin `person`: el correo se
 * queda solo en la base de MtyRespira; a Core DB solo llega el conteo.
 */
export function buildAlertWaitlistSignalPayload({ cityId, citySlug, route }: AlertWaitlistSignalInput) {
  const data = addBrowserContext({
    subtype: 'air_quality_alerts',
    channel: 'email',
    consent: 'explicit',
    city_id: cityId,
    city_slug: citySlug,
  });

  return {
    space_key: CORE_SPACE_KEY,
    app_key: CORE_APP_KEY,
    kind: WAITLIST_SIGNAL_KIND,
    title: 'Suscripción a alertas de calidad del aire',
    summary: 'Persona pidió alertas por correo (pendiente de confirmar).',
    priority: 'low',
    route,
    action_label: 'Recibir alertas',
    data,
  };
}

export function submitAlertWaitlistSignal(input: AlertWaitlistSignalInput) {
  return submitCoreSignal(buildAlertWaitlistSignalPayload(input));
}
