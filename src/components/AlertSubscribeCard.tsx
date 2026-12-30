import { FormEvent, useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { IoChevronDown, IoMailUnreadOutline, IoNotificationsOutline } from 'react-icons/io5';
import { MONTERREY_LOCATIONS_WITH_COORDS } from '../services/apiService';
import {
  AlertRpcReason,
  isAlertsSubscribeEnabled,
  isValidAlertEmail,
  subscribeToAlerts,
} from '../services/alertSubscriptionService';
import { submitAlertWaitlistSignal } from '../services/coreSignalService';
import { getCityShortName, summarizeCities, summarizeSelection } from '../utils/cityDisplayName';
import { getCitySlug } from '../utils/cityRoutingUtils';

interface AlertSubscribeCardProps {
  defaultCityId: number;
}

interface SubmittedRequest {
  email: string;
  places: string;
}

type FormState = 'idle' | 'sending' | 'done' | 'error';
type Field = 'email' | 'cities' | 'consent';

const FIELD_ERRORS: Record<Field, string> = {
  email: 'Escribe un correo válido.',
  cities: 'Elige al menos un municipio.',
  consent: 'Marca la casilla para poder escribirte.',
};

const CONTROL_CLASS =
  'h-11 w-full rounded-lg border bg-[var(--mty-surface)] px-3 text-base text-[var(--mty-text)] focus:outline-none focus:ring-2 focus:ring-[var(--mty-focus)] sm:text-sm';
const LABEL_CLASS = 'mb-1 block text-sm font-semibold text-[var(--mty-text)]';
const ERROR_CLASS = 'text-sm font-semibold text-[var(--mty-text)]';
const CITY_ROW_CLASS =
  'flex min-h-[2.5rem] min-w-0 cursor-pointer items-center gap-2.5 text-sm text-[var(--mty-text)]';
const CHECKBOX_CLASS =
  'h-[1.125rem] w-[1.125rem] shrink-0 accent-[var(--mty-accent)] focus:outline-none focus:ring-2 focus:ring-[var(--mty-focus)]';

const ERROR_MESSAGES: Partial<Record<AlertRpcReason, string>> = {
  invalid_email: 'Revisa tu correo; parece que tiene un error.',
  consent_required: 'Necesitamos tu permiso para escribirte.',
  invalid_city: 'Elige un municipio de la lista.',
  rate_limited: 'Recibimos muchas solicitudes. Intenta de nuevo en una hora.',
};

const TITLE_ID = 'alertas-titulo';
const GENERIC_ERROR = 'No pudimos registrar tu solicitud ahora. Intenta más tarde.';

export default function AlertSubscribeCard({ defaultCityId }: AlertSubscribeCardProps) {
  const [email, setEmail] = useState('');
  // null: la persona no ha elegido y seguimos al municipio del tablero.
  const [chosenIds, setChosenIds] = useState<number[] | null>(null);
  const [consent, setConsent] = useState(false);
  const [state, setState] = useState<FormState>('idle');
  const [errorMessage, setErrorMessage] = useState('');
  const [invalidField, setInvalidField] = useState<Field | null>(null);
  const [citiesOpen, setCitiesOpen] = useState(false);
  // Lo que la persona acaba de escribir; solo vive en memoria para mostrárselo.
  const [submitted, setSubmitted] = useState<SubmittedRequest | null>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const citiesRef = useRef<HTMLButtonElement>(null);
  const consentRef = useRef<HTMLInputElement>(null);
  const returningToForm = useRef(false);
  const emailId = useId();
  const citiesLabelId = useId();
  const citiesValueId = useId();
  const citiesPanelId = useId();
  const consentId = useId();
  const errorId = useId();

  // El formulario y el resultado se reemplazan entre sí: movemos el foco para que
  // teclado y lector de pantalla no se queden en un elemento que ya no existe.
  useEffect(() => {
    if (state === 'done') {
      titleRef.current?.focus();
    } else if (state === 'idle' && returningToForm.current) {
      returningToForm.current = false;
      emailRef.current?.focus();
    }
  }, [state]);

  // Al llegar con #alertas-titulo, el tablero puede seguir cargando y App busca el
  // ancla una sola vez; por eso la tarjeta se desplaza sola cuando aparece.
  useEffect(() => {
    if (window.location.hash === `#${TITLE_ID}`) {
      document.getElementById(TITLE_ID)?.scrollIntoView({ block: 'start' });
    }
  }, []);

  if (!isAlertsSubscribeEnabled()) {
    return null;
  }

  const cityIds = chosenIds ?? [defaultCityId];
  const selectedCities = MONTERREY_LOCATIONS_WITH_COORDS.filter((city) => cityIds.includes(city.city_id));
  const allSelected = cityIds.length === MONTERREY_LOCATIONS_WITH_COORDS.length;
  const clearError = (field: Field) => {
    setInvalidField((current) => (current === field ? null : current));
    setState((current) => (current === 'error' ? 'idle' : current));
  };
  const chooseCities = (ids: number[]) => {
    setChosenIds(ids);
    clearError('cities');
  };
  const toggleCity = (id: number) =>
    chooseCities(cityIds.includes(id) ? cityIds.filter((item) => item !== id) : [...cityIds, id]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (state === 'sending') return;

    // El botón siempre responde: si falta algo, lo decimos y llevamos ahí el foco.
    if (!isValidAlertEmail(email)) {
      setInvalidField('email');
      emailRef.current?.focus();
      return;
    }
    if (cityIds.length === 0) {
      setInvalidField('cities');
      setCitiesOpen(true);
      citiesRef.current?.focus();
      return;
    }
    if (!consent) {
      setInvalidField('consent');
      consentRef.current?.focus();
      return;
    }

    setInvalidField(null);
    setCitiesOpen(false);
    setState('sending');
    const result = await subscribeToAlerts(email, cityIds, consent);

    if (!result.ok) {
      setErrorMessage((result.reason && ERROR_MESSAGES[result.reason]) || GENERIC_ERROR);
      setState('error');
      return;
    }

    setSubmitted({ email: email.trim(), places: summarizeCities(selectedCities.map((item) => item.name)) });
    setState('done');
    setConsent(false);

    selectedCities.forEach((city) => {
      void submitAlertWaitlistSignal({
        cityId: city.city_id,
        citySlug: getCitySlug(city),
        route: window.location.pathname,
      }).catch(() => undefined);
    });
  };

  const handleStartOver = () => {
    returningToForm.current = true;
    setSubmitted(null);
    setState('idle');
  };

  const fieldError = (field: Field) =>
    invalidField === field && <p id={errorId} role="alert" className={`mt-1 ${ERROR_CLASS}`}>{FIELD_ERRORS[field]}</p>;
  const borderFor = (field: Field) =>
    invalidField === field ? 'border-[var(--mty-text)]' : 'border-[var(--mty-border)]';
  const done = state === 'done' && submitted;
  const HeaderIcon = done ? IoMailUnreadOutline : IoNotificationsOutline;

  return (
    <section
      aria-labelledby={TITLE_ID}
      className="surface-card p-4 sm:p-5"
    >
      <div className="flex items-start gap-3">
        <HeaderIcon aria-hidden="true" className="mt-0.5 h-6 w-6 shrink-0 text-[var(--mty-accent)]" />
        <div className="min-w-0">
          <h2
            id={TITLE_ID}
            ref={titleRef}
            tabIndex={-1}
            className="scroll-mt-24 text-lg font-bold leading-snug text-[var(--mty-text)] focus:outline-none"
          >
            {done ? 'Falta que confirmes tu correo' : 'Avísame cuando el aire empeore'}
          </h2>
          {done ? (
            // La respuesta es la misma para correos nuevos e inscritos, a propósito:
            // el texto cubre ambos casos sin revelar cuál es.
            <>
              <p className="mt-1 text-sm text-[var(--mty-text)]">
                En unas horas llegará un enlace a <strong className="[overflow-wrap:anywhere]">{submitted.email}</strong>{' '}
                para activar tus alertas de <strong>{submitted.places}</strong>.
              </p>
              <p className="mt-2 text-xs text-[var(--mty-muted-text)]">
                Revisa también spam. Si ya las tenías activas, no llegará otro correo.
              </p>
              <button
                type="button"
                onClick={handleStartOver}
                className="mt-3 rounded text-left text-sm font-semibold text-[var(--mty-accent)] underline underline-offset-4 focus:outline-none focus:ring-2 focus:ring-[var(--mty-focus)]"
              >
                Cambiar correo o municipios
              </button>
            </>
          ) : (
            <p className="mt-0.5 text-sm text-[var(--mty-muted-text)]">
              Un correo gratis si llega a «dañino para grupos sensibles» o peor. Puede tardar unas horas.
            </p>
          )}
        </div>
      </div>

      {!done && (
        <form onSubmit={handleSubmit} noValidate className="mt-3 grid gap-3 sm:grid-cols-2">
          <div className="min-w-0">
            <label htmlFor={emailId} className={LABEL_CLASS}>
              Correo
            </label>
            <input
              ref={emailRef}
              id={emailId}
              type="email"
              autoComplete="email"
              inputMode="email"
              placeholder="nombre@correo.com"
              value={email}
              onChange={(event) => {
                setEmail(event.target.value);
                clearError('email');
              }}
              maxLength={254}
              aria-invalid={invalidField === 'email'}
              aria-describedby={invalidField === 'email' ? errorId : undefined}
              className={`${CONTROL_CLASS} placeholder:text-[var(--mty-muted-text)] ${borderFor('email')}`}
            />
            {fieldError('email')}
          </div>

          <div className="min-w-0">
            <span id={citiesLabelId} className={LABEL_CLASS}>
              Municipios
            </span>
            <button
              ref={citiesRef}
              type="button"
              aria-expanded={citiesOpen}
              aria-controls={citiesPanelId}
              aria-labelledby={`${citiesLabelId} ${citiesValueId}`}
              aria-describedby={invalidField === 'cities' ? errorId : undefined}
              onClick={() => setCitiesOpen((open) => !open)}
              className={`${CONTROL_CLASS} flex items-center justify-between gap-2 text-left ${borderFor('cities')}`}
            >
              <span id={citiesValueId} className="truncate">
                {summarizeSelection(selectedCities.map((city) => city.name), MONTERREY_LOCATIONS_WITH_COORDS.length)}
              </span>
              <IoChevronDown
                aria-hidden="true"
                className={`h-4 w-4 shrink-0 text-[var(--mty-muted-text)] ${citiesOpen ? 'rotate-180' : ''}`}
              />
            </button>
            {fieldError('cities')}
          </div>

          <div
            id={citiesPanelId}
            role="group"
            aria-labelledby={citiesLabelId}
            hidden={!citiesOpen}
            className={`grid-cols-2 gap-x-3 rounded-lg border border-[var(--mty-border)] px-3 py-1 sm:col-span-2 md:grid-cols-5 ${
              citiesOpen ? 'grid' : 'hidden'
            }`}
          >
            <label className={CITY_ROW_CLASS}>
              <input
                type="checkbox"
                checked={allSelected}
                onChange={() => chooseCities(allSelected ? [] : MONTERREY_LOCATIONS_WITH_COORDS.map((city) => city.city_id))}
                className={CHECKBOX_CLASS}
              />
              Todos
            </label>
            {MONTERREY_LOCATIONS_WITH_COORDS.map((city) => (
              <label key={city.city_id} className={CITY_ROW_CLASS}>
                <input
                  type="checkbox"
                  checked={cityIds.includes(city.city_id)}
                  onChange={() => toggleCity(city.city_id)}
                  className={CHECKBOX_CLASS}
                />
                {getCityShortName(city.name)}
              </label>
            ))}
          </div>

          <div className="grid gap-3 sm:col-span-2 sm:flex sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-start gap-2.5">
              <input
                ref={consentRef}
                id={consentId}
                type="checkbox"
                checked={consent}
                onChange={(event) => {
                  setConsent(event.target.checked);
                  clearError('consent');
                }}
                aria-invalid={invalidField === 'consent'}
                aria-describedby={invalidField === 'consent' ? errorId : undefined}
                className={`${CHECKBOX_CLASS} mt-px`}
              />
              {/* Si cambia este texto, sube ALERTS_CONSENT_TEXT_VERSION. */}
              <div>
                <label htmlFor={consentId} className="block text-sm leading-5 text-[var(--mty-muted-text)]">
                  Acepto que guarden mi correo solo para enviarme estas alertas.{' '}
                  <Link to="/politica-de-privacidad#alertas" className="whitespace-nowrap underline underline-offset-2">Ver privacidad</Link>
                </label>
                {fieldError('consent')}
              </div>
            </div>
            <button
              type="submit"
              disabled={state === 'sending'}
              className="inline-flex h-11 w-full shrink-0 items-center justify-center rounded-lg bg-[var(--mty-accent)] px-5 text-sm font-semibold text-[var(--mty-on-accent)] transition hover:opacity-90 focus:outline-none focus:ring-2 focus:ring-[var(--mty-focus)] focus:ring-offset-2 focus:ring-offset-[var(--mty-surface)] disabled:opacity-60 sm:w-auto"
            >
              {state === 'sending' ? 'Enviando…' : 'Quiero recibir alertas'}
            </button>
          </div>

          {state === 'error' && !invalidField && (
            <p role="alert" className={`${ERROR_CLASS} sm:col-span-2`}>{errorMessage}</p>
          )}
        </form>
      )}
    </section>
  );
}
