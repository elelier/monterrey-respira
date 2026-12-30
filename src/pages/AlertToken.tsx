import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { IoAlertCircleOutline, IoCheckmarkCircleOutline, IoNotificationsOutline } from 'react-icons/io5';
import Layout from '../components/Layout';
import { SurfaceCard } from '../components/ui/VisualPrimitives';
import {
  AlertRpcResult,
  confirmAlerts,
  parseAlertTokens,
  unsubscribeFromAlerts,
} from '../services/alertSubscriptionService';
import { summarizeCities } from '../utils/cityDisplayName';
import { slugifyCityName } from '../utils/cityRoutingUtils';

type Mode = 'confirm' | 'unsubscribe';
type ViewState = 'ready' | 'working' | 'done' | 'error';

interface AlertTokenPageProps {
  mode: Mode;
}

interface ResultView {
  title: string;
  message: string;
  /** Primer municipio confirmado, para enlazar a su lectura. */
  citySlug?: string;
  active?: boolean;
  canRetry?: boolean;
  canSubscribe?: boolean;
}

const INVALID_LINK: ResultView = {
  title: 'Este enlace no es válido',
  message: 'Vuelve al correo y pulsa el botón otra vez. Si copiaste el enlace, revisa que esté completo.',
};

function describeResults(mode: Mode, results: readonly AlertRpcResult[]): ResultView & { ok: boolean } {
  // Repetir es seguro: lo que ya se activó o dio de baja responde igual. Por eso
  // una falla de red en un solo municipio ofrece reintentar todo.
  const failed = results.find((item) => item.reason === 'network_error' || item.reason === 'timeout');
  const succeeded = results.filter((item) => item.ok);
  if (failed || succeeded.length === 0) {
    return { ok: false, ...describeResult(mode, failed ?? results[0], []) };
  }

  const cityNames = succeeded.flatMap((item) => (item.cityName ? [item.cityName] : []));
  const allActive = succeeded.every((item) => item.status === 'already_active');
  const view = describeResult(mode, { ok: true, status: allActive ? 'already_active' : succeeded[0].status }, cityNames);
  const partial = succeeded.length < results.length;
  return {
    ok: true,
    ...view,
    message: partial ? `${view.message} Los demás municipios del enlace ya no estaban disponibles.` : view.message,
  };
}

function describeResult(mode: Mode, result: AlertRpcResult, cityNames: readonly string[]): ResultView {
  const city = cityNames.length > 0 ? summarizeCities(cityNames) : null;

  if (result.ok) {
    if (mode === 'unsubscribe') {
      return {
        title: 'Te diste de baja',
        message: `Listo, ya no te enviaremos alertas${city ? ` de ${city}` : ''}.`,
        canSubscribe: true,
      };
    }
    return {
      title: result.status === 'already_active' ? 'Tus alertas ya estaban activas' : 'Tus alertas están activas',
      message: `Te escribiremos cuando el aire${city ? ` en ${city}` : ''} empeore.`,
      citySlug: cityNames.length > 0 ? slugifyCityName(cityNames[0]) : undefined,
      active: true,
    };
  }

  switch (result.reason) {
    case 'expired':
      return {
        title: 'Este enlace caducó',
        message: 'Los enlaces duran 7 días. Suscríbete otra vez y te enviaremos uno nuevo.',
        canSubscribe: true,
      };
    case 'unsubscribed':
      return {
        title: 'Te habías dado de baja',
        message: 'Este enlace ya no activa las alertas. Si quieres volver, suscríbete otra vez.',
        canSubscribe: true,
      };
    case 'invalid_token':
      return INVALID_LINK;
    default:
      return {
        title: mode === 'confirm' ? 'No pudimos activar tus alertas' : 'No pudimos darte de baja',
        message: 'Hubo un problema de conexión. Intenta de nuevo en unos minutos.',
        canRetry: result.reason === 'network_error' || result.reason === 'timeout',
      };
  }
}

const PRIMARY_ACTION =
  'inline-flex items-center justify-center rounded-full bg-[var(--mty-accent)] px-6 py-3 text-center text-base font-semibold !text-[var(--mty-on-accent)] transition hover:opacity-90 focus:outline-none focus:ring-2 focus:ring-[var(--mty-focus)] focus:ring-offset-2 disabled:opacity-60';
const SECONDARY_ACTION =
  'rounded text-sm font-semibold text-[var(--mty-accent)] underline underline-offset-4 focus:outline-none focus:ring-2 focus:ring-[var(--mty-focus)]';

export default function AlertTokenPage({ mode }: AlertTokenPageProps) {
  const [searchParams] = useSearchParams();
  // Se guarda en memoria al abrir la página: luego se quita de la URL y debe
  // seguir disponible para reintentar.
  const [token] = useState(() => searchParams.get('token'));
  const tokens = parseAlertTokens(token);
  const tokenIsValid = tokens.length > 0;
  const [state, setState] = useState<ViewState>(tokenIsValid ? 'ready' : 'error');
  const [result, setResult] = useState<ResultView>(INVALID_LINK);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const autoRan = useRef(false);

  // Quita el token de la barra de direcciones en cuanto lo leemos, para que no
  // quede en el historial ni lo capture ningún script de terceros.
  useEffect(() => {
    if (token && window.location.search) {
      window.history.replaceState(window.history.state, '', window.location.pathname);
    }
  }, [token]);

  const run = async () => {
    if (!tokenIsValid) return;
    setState('working');
    const call = mode === 'confirm' ? confirmAlerts : unsubscribeFromAlerts;
    const view = describeResults(mode, await Promise.all(tokens.map((item) => call(item))));
    setResult(view);
    setState(view.ok ? 'done' : 'error');
    // El botón que tenía el foco desaparece; el título ya cuenta el resultado.
    window.requestAnimationFrame(() => titleRef.current?.focus());
  };

  // La baja es de un clic: ocurre al abrir el enlace del correo.
  // La confirmación pide un clic aquí para que los escáneres de correo no la activen solos.
  useEffect(() => {
    if (mode === 'unsubscribe' && tokenIsValid && !autoRan.current) {
      autoRan.current = true;
      void run();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, tokenIsValid]);

  const finished = state === 'done' || state === 'error';
  const pendingTitle = mode === 'confirm' ? 'Último paso: activa tus alertas' : 'Dándote de baja…';
  const Icon = state === 'done' ? IoCheckmarkCircleOutline : state === 'error' ? IoAlertCircleOutline : IoNotificationsOutline;

  return (
    <Layout>
      <SurfaceCard as="section" className="mx-auto mt-4 max-w-2xl p-6 sm:mt-10 sm:p-10">
        <span
          aria-hidden="true"
          className={`flex h-14 w-14 items-center justify-center rounded-full ${
            state === 'error'
              ? 'bg-[var(--mty-surface-muted)] text-[var(--mty-text)]'
              : 'bg-[var(--mty-accent)] text-[var(--mty-on-accent)]'
          }`}
        >
          <Icon className="h-8 w-8" />
        </span>
        <p className="mt-5 text-xs font-bold uppercase tracking-wide text-[var(--mty-accent)]">Alertas por correo</p>
        <h1
          ref={titleRef}
          tabIndex={-1}
          className="mt-1 text-2xl font-black leading-tight text-[var(--mty-text)] focus:outline-none sm:text-4xl"
        >
          {finished ? result.title : pendingTitle}
        </h1>

        {!finished && mode === 'confirm' && (
          <>
            <p className="mt-3 text-base text-[var(--mty-text)]">
              Con este clic empezamos a avisarte cuando el aire empeore.
            </p>
            <button
              type="button"
              onClick={() => void run()}
              disabled={state === 'working'}
              className={`${PRIMARY_ACTION} mt-6 w-full sm:w-auto`}
            >
              {state === 'working' ? 'Activando…' : 'Activar mis alertas'}
            </button>
          </>
        )}
        {!finished && mode === 'unsubscribe' && (
          <p role="status" className="mt-3 text-base text-[var(--mty-text)]">Un momento…</p>
        )}

        {finished && (
          <>
            <p role={state === 'error' ? 'alert' : 'status'} className="mt-3 text-base text-[var(--mty-text)]">
              {result.message}
            </p>

            {result.active && (
              <p className="mt-2 text-sm text-[var(--mty-muted-text)]">
                Puedes darte de baja en un clic desde cualquier correo.
              </p>
            )}

            <div className="mt-6 flex flex-col items-stretch gap-4 sm:flex-row sm:flex-wrap sm:items-center">
              {result.canRetry && (
                <button type="button" onClick={() => void run()} className={PRIMARY_ACTION}>Intentar de nuevo</button>
              )}
              {result.active && (
                // Enlace normal a propósito: el tablero lee ?city= solo al cargar la página.
                <a href={result.citySlug ? `/?city=${result.citySlug}` : '/'} className={PRIMARY_ACTION}>
                  Ver cómo está el aire ahora
                </a>
              )}
              {result.canSubscribe && (
                <Link to="/#alertas-titulo" className={mode === 'confirm' ? PRIMARY_ACTION : SECONDARY_ACTION}>
                  Suscribirme otra vez
                </Link>
              )}
              {!result.active && (
                <Link to="/" className={SECONDARY_ACTION}>Ir al inicio</Link>
              )}
            </div>
          </>
        )}
      </SurfaceCard>
    </Layout>
  );
}
