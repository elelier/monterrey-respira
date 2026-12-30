import { FormEvent, useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { IoMailUnreadOutline, IoNotificationsOutline } from 'react-icons/io5';
import { MONTERREY_LOCATIONS_WITH_COORDS } from '../services/apiService';
import {
  AlertRpcReason,
  isAlertsSubscribeEnabled,
  isValidAlertEmail,
  subscribeToAlerts,
} from '../services/alertSubscriptionService';
import { submitAlertWaitlistSignal } from '../services/coreSignalService';
import { getCityDisplayName, summarizeCities } from '../utils/cityDisplayName';
import { getCitySlug } from '../utils/cityRoutingUtils';

interface AlertSubscribeCardProps {
  defaultCityId: number;
}

interface SubmittedRequest {
  email: string;
  places: string;
}

type FormState = 'idle' | 'sending' | 'done' | 'error';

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
  // Lo que la persona acaba de escribir; solo vive en memoria para mostrárselo.
  const [submitted, setSubmitted] = useState<SubmittedRequest | null>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const returningToForm = useRef(false);
  const emailId = useId();
  const citiesLabelId = useId();
  const consentId = useId();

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
  const allSelected = cityIds.length === MONTERREY_LOCATIONS_WITH_COORDS.length;
  const toggleCity = (id: number) =>
    setChosenIds(cityIds.includes(id) ? cityIds.filter((item) => item !== id) : [...cityIds, id]);

  const canSubmit = cityIds.length > 0 && consent && isValidAlertEmail(email) && state !== 'sending';

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canSubmit) return;

    setState('sending');
    const result = await subscribeToAlerts(email, cityIds, consent);

    if (!result.ok) {
      setErrorMessage((result.reason && ERROR_MESSAGES[result.reason]) || GENERIC_ERROR);
      setState('error');
      return;
    }

    const cities = MONTERREY_LOCATIONS_WITH_COORDS.filter((item) => cityIds.includes(item.city_id));
    setSubmitted({ email: email.trim(), places: summarizeCities(cities.map((item) => item.name)) });
    setState('done');
    setConsent(false);

    cities.forEach((city) => {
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

  const done = state === 'done' && submitted;
  const HeaderIcon = done ? IoMailUnreadOutline : IoNotificationsOutline;

  return (
    <section
      aria-labelledby={TITLE_ID}
      className="surface-card surface-card--highlight rounded-[1.35rem] p-4 sm:p-5"
    >
      <div className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--mty-accent)] text-[var(--mty-on-accent)]"
        >
          <HeaderIcon className="h-5 w-5" />
        </span>
        <div className="min-w-0">
          <p className="text-xs font-bold uppercase tracking-wide text-[var(--mty-accent)]">Alertas gratis por correo</p>
          <h2
            id={TITLE_ID}
            ref={titleRef}
            tabIndex={-1}
            className="scroll-mt-24 text-lg font-black text-[var(--mty-text)] focus:outline-none"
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
            <p className="mt-1 text-sm text-[var(--mty-muted-text)]">
              Te escribimos si llega a «dañino para grupos sensibles» o peor. El aviso puede tardar unas horas; no es un
              servicio de emergencias.
            </p>
          )}
        </div>
      </div>

      {!done && (
        <form onSubmit={handleSubmit} noValidate className="mt-4 grid gap-4">
          <div className="sm:max-w-md">
            <label htmlFor={emailId} className="mb-1 block text-sm font-semibold text-[var(--mty-text)]">
              Correo
            </label>
            <input
              ref={emailRef}
              id={emailId}
              type="email"
              autoComplete="email"
              inputMode="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              maxLength={254}
              className="w-full rounded-xl border border-[var(--mty-border)] bg-[var(--mty-surface)] p-2 text-sm text-[var(--mty-text)] focus:outline-none focus:ring-2 focus:ring-[var(--mty-focus)]"
            />
          </div>
          <div role="group" aria-labelledby={citiesLabelId}>
            <div className="mb-2 flex items-center justify-between gap-3">
              <span id={citiesLabelId} className="text-sm font-semibold text-[var(--mty-text)]">Municipios</span>
              <button
                type="button"
                onClick={() => setChosenIds(allSelected ? [] : MONTERREY_LOCATIONS_WITH_COORDS.map((city) => city.city_id))}
                className="rounded text-sm font-semibold text-[var(--mty-accent)] underline underline-offset-4 focus:outline-none focus:ring-2 focus:ring-[var(--mty-focus)]"
              >
                {allSelected ? 'Quitar todos' : 'Elegir todos'}
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {MONTERREY_LOCATIONS_WITH_COORDS.map((city) => {
                const selected = cityIds.includes(city.city_id);
                return (
                  <label
                    key={city.city_id}
                    className={`flex cursor-pointer items-center gap-2 rounded-full border px-3 py-2 text-sm text-[var(--mty-text)] transition focus-within:ring-2 focus-within:ring-[var(--mty-focus)] ${
                      selected
                        ? 'border-[var(--mty-accent)] bg-[var(--mty-accent-soft)] font-semibold'
                        : 'border-[var(--mty-border)] bg-[var(--mty-surface)]'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={selected}
                      onChange={() => toggleCity(city.city_id)}
                      className="accent-[var(--mty-accent)] focus:outline-none"
                    />
                    {getCityDisplayName(city.name)}
                  </label>
                );
              })}
            </div>
          </div>

          <div className="flex items-start gap-2">
            <input
              id={consentId}
              type="checkbox"
              checked={consent}
              onChange={(event) => setConsent(event.target.checked)}
              className="mt-1"
            />
            <label htmlFor={consentId} className="text-xs text-[var(--mty-muted-text)]">
              Acepto que MonterreyRespira guarde mi correo y municipios solo para enviarme alertas de calidad del aire.
              Puedo darme de baja en un clic desde cualquier correo. Consulta la{' '}
              <Link to="/politica-de-privacidad#alertas" className="underline">política de privacidad</Link>.
            </label>
          </div>

          {state === 'error' && (
            <p role="alert" className="text-xs text-[var(--mty-text)]">{errorMessage}</p>
          )}

          <div>
            <button
              type="submit"
              disabled={!canSubmit}
              className="inline-flex items-center justify-center rounded-full bg-[var(--mty-accent)] px-5 py-2 text-sm font-semibold text-[var(--mty-on-accent)] transition hover:opacity-90 focus:outline-none focus:ring-2 focus:ring-[var(--mty-focus)] disabled:opacity-50"
            >
              {state === 'sending' ? 'Enviando…' : 'Quiero recibir alertas'}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
