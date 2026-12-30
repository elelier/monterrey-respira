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
import { getCityDisplayName } from '../utils/cityDisplayName';
import { getCitySlug } from '../utils/cityRoutingUtils';

interface AlertSubscribeCardProps {
  defaultCityId: number;
}

interface SubmittedRequest {
  email: string;
  cityName: string;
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
  const [cityId, setCityId] = useState(defaultCityId);
  const [cityTouched, setCityTouched] = useState(false);
  const [consent, setConsent] = useState(false);
  const [state, setState] = useState<FormState>('idle');
  const [errorMessage, setErrorMessage] = useState('');
  // Lo que la persona acaba de escribir; solo vive en memoria para mostrárselo.
  const [submitted, setSubmitted] = useState<SubmittedRequest | null>(null);
  const resultHeadingRef = useRef<HTMLHeadingElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const returningToForm = useRef(false);
  const emailId = useId();
  const cityIdField = useId();
  const consentId = useId();

  // Sigue al municipio del tablero mientras la persona no elija otro en el formulario.
  useEffect(() => {
    if (!cityTouched) {
      setCityId(defaultCityId);
    }
  }, [defaultCityId, cityTouched]);

  // El formulario y el resultado se reemplazan entre sí: movemos el foco para que
  // teclado y lector de pantalla no se queden en un elemento que ya no existe.
  useEffect(() => {
    if (state === 'done') {
      resultHeadingRef.current?.focus();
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

  const canSubmit = consent && isValidAlertEmail(email) && state !== 'sending';

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canSubmit) return;

    setState('sending');
    const result = await subscribeToAlerts(email, cityId, consent);

    if (!result.ok) {
      setErrorMessage((result.reason && ERROR_MESSAGES[result.reason]) || GENERIC_ERROR);
      setState('error');
      return;
    }

    const city = MONTERREY_LOCATIONS_WITH_COORDS.find((item) => item.city_id === cityId);
    setSubmitted({ email: email.trim(), cityName: city ? getCityDisplayName(city.name) : 'tu municipio' });
    setState('done');
    setConsent(false);

    if (city) {
      void submitAlertWaitlistSignal({
        cityId,
        citySlug: getCitySlug(city),
        route: window.location.pathname,
      }).catch(() => undefined);
    }
  };

  const handleStartOver = () => {
    returningToForm.current = true;
    setSubmitted(null);
    setState('idle');
  };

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
          <IoNotificationsOutline className="h-5 w-5" />
        </span>
        <div className="min-w-0">
          <p className="text-xs font-bold uppercase tracking-wide text-[var(--mty-accent)]">Alertas gratis por correo</p>
          <h2 id={TITLE_ID} className="scroll-mt-24 text-lg font-black text-[var(--mty-text)]">
            Avísame cuando el aire empeore
          </h2>
          <p className="mt-1 text-sm text-[var(--mty-muted-text)]">
            Te escribimos cuando la lectura disponible de tu municipio pase a «dañina para grupos sensibles» o peor.
            Las lecturas llegan cada pocas horas, así que el aviso puede tardar; no es un servicio de emergencias.
          </p>
        </div>
      </div>

      {state === 'done' && submitted ? (
        <div className="mt-4 rounded-2xl border border-[var(--mty-border)] bg-[var(--mty-surface)] p-4">
          <div className="flex items-start gap-3">
            <IoMailUnreadOutline aria-hidden="true" className="mt-0.5 h-6 w-6 shrink-0 text-[var(--mty-accent)]" />
            <div className="min-w-0">
              <h3
                ref={resultHeadingRef}
                tabIndex={-1}
                className="text-base font-black text-[var(--mty-text)] focus:outline-none"
              >
                Recibimos tu solicitud para {submitted.cityName}
              </h3>
              <p className="mt-1 text-sm text-[var(--mty-text)]">
                Falta un paso: confirmar desde tu correo,{' '}
                <strong className="[overflow-wrap:anywhere]">{submitted.email}</strong>.
              </p>
            </div>
          </div>

          {/* La respuesta es la misma para correos nuevos e inscritos, a propósito:
              el texto cubre ambos casos sin revelar cuál es. */}
          <ol className="mt-4 list-decimal space-y-2 pl-5 text-sm text-[var(--mty-text)]">
            <li>
              <strong>Espera el correo.</strong> No llega al instante: sale con la próxima actualización de lecturas y
              puede tardar varias horas.
            </li>
            <li>
              <strong>Búscalo por su asunto:</strong> «Confirma tus alertas de calidad del aire». Si no lo ves, revisa
              spam o promociones.
            </li>
            <li>
              <strong>Pulsa «Confirmar mi correo»</strong> y, en la página que se abre, «Activar mis alertas». Empiezan en
              ese momento.
            </li>
          </ol>

          <p className="mt-4 rounded-xl bg-[var(--mty-accent-soft)] p-3 text-sm text-[var(--mty-text)]">
            <strong>¿Ya te habías inscrito en {submitted.cityName}?</strong> Si ya confirmaste, tus alertas siguen
            activas y no te llegará otro correo. Si te faltó confirmar, usa el correo que ya te enviamos.
          </p>

          <button
            type="button"
            onClick={handleStartOver}
            className="mt-4 rounded text-left text-sm font-semibold text-[var(--mty-accent)] underline underline-offset-4 focus:outline-none focus:ring-2 focus:ring-[var(--mty-focus)]"
          >
            Corregir el correo o agregar otro municipio
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="mt-4 grid gap-3 sm:grid-cols-2">
          <div>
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
          <div>
            <label htmlFor={cityIdField} className="mb-1 block text-sm font-semibold text-[var(--mty-text)]">
              Municipio
            </label>
            <select
              id={cityIdField}
              value={cityId}
              onChange={(event) => {
                setCityId(Number(event.target.value));
                setCityTouched(true);
              }}
              className="w-full rounded-xl border border-[var(--mty-border)] bg-[var(--mty-surface)] p-2 text-sm text-[var(--mty-text)] focus:outline-none focus:ring-2 focus:ring-[var(--mty-focus)]"
            >
              {MONTERREY_LOCATIONS_WITH_COORDS.map((city) => (
                <option key={city.city_id} value={city.city_id}>{getCityDisplayName(city.name)}</option>
              ))}
            </select>
          </div>

          <div className="flex items-start gap-2 sm:col-span-2">
            <input
              id={consentId}
              type="checkbox"
              checked={consent}
              onChange={(event) => setConsent(event.target.checked)}
              className="mt-1"
            />
            <label htmlFor={consentId} className="text-xs text-[var(--mty-muted-text)]">
              Acepto que MonterreyRespira guarde mi correo y municipio solo para enviarme alertas de calidad del aire.
              Puedo darme de baja en un clic desde cualquier correo. Consulta la{' '}
              <Link to="/politica-de-privacidad#alertas" className="underline">política de privacidad</Link>.
            </label>
          </div>

          {state === 'error' && (
            <p role="alert" className="text-xs text-[var(--mty-text)] sm:col-span-2">{errorMessage}</p>
          )}

          <div className="sm:col-span-2">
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
