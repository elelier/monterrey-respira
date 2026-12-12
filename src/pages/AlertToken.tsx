import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import Layout from '../components/Layout';
import { PageMasthead, SurfaceCard } from '../components/ui/VisualPrimitives';
import {
  AlertRpcResult,
  confirmAlerts,
  isValidAlertToken,
  unsubscribeFromAlerts,
} from '../services/alertSubscriptionService';

type Mode = 'confirm' | 'unsubscribe';
type ViewState = 'ready' | 'working' | 'done' | 'error';

interface AlertTokenPageProps {
  mode: Mode;
}

function describeResult(mode: Mode, result: AlertRpcResult): string {
  const city = result.cityName ? ` para ${result.cityName}` : '';

  if (result.ok) {
    if (mode === 'unsubscribe') {
      return `Listo, ya no te enviaremos alertas${city}.`;
    }
    return result.status === 'already_active'
      ? `Tus alertas${city} ya estaban activas.`
      : `¡Confirmado! Te avisaremos cuando el aire empeore${city}.`;
  }

  switch (result.reason) {
    case 'expired':
      return 'Este enlace caducó. Vuelve a suscribirte desde la página principal.';
    case 'unsubscribed':
      return 'Te diste de baja antes. Si quieres volver, suscríbete desde la página principal.';
    case 'invalid_token':
      return 'Este enlace no es válido. Revisa que lo hayas copiado completo.';
    default:
      return 'No pudimos completar la acción ahora. Intenta de nuevo en unos minutos.';
  }
}

export default function AlertTokenPage({ mode }: AlertTokenPageProps) {
  const [searchParams] = useSearchParams();
  // Se guarda en memoria al abrir la página: luego se quita de la URL y debe
  // seguir disponible para reintentar.
  const [token] = useState(() => searchParams.get('token'));
  const tokenIsValid = isValidAlertToken(token);
  const [state, setState] = useState<ViewState>(tokenIsValid ? 'ready' : 'error');
  const [canRetry, setCanRetry] = useState(false);
  const [message, setMessage] = useState(
    tokenIsValid ? '' : 'Este enlace no es válido. Revisa que lo hayas copiado completo.',
  );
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
    const result = mode === 'confirm' ? await confirmAlerts(token) : await unsubscribeFromAlerts(token);
    setMessage(describeResult(mode, result));
    setCanRetry(!result.ok && (result.reason === 'network_error' || result.reason === 'timeout'));
    setState(result.ok ? 'done' : 'error');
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

  const title = mode === 'confirm' ? 'Confirma tus alertas' : 'Darte de baja de las alertas';

  return (
    <Layout>
      <PageMasthead eyebrow="Alertas por correo" title={title} />
      <SurfaceCard className="mx-auto max-w-xl p-5">
        {state === 'ready' && mode === 'confirm' && (
          <div className="space-y-3">
            <p className="text-sm text-[var(--mty-text)]">
              Pulsa el botón para activar las alertas de calidad del aire en tu correo.
            </p>
            <button
              type="button"
              onClick={() => void run()}
              className="rounded-full bg-[var(--mty-accent-soft)] px-4 py-2 text-sm font-semibold text-[var(--mty-text)] focus:outline-none focus:ring-2 focus:ring-[var(--mty-focus)]"
            >
              Confirmar mis alertas
            </button>
          </div>
        )}
        {(state === 'working' || (state === 'ready' && mode === 'unsubscribe')) && (
          <p role="status" className="text-sm text-[var(--mty-text)]">Un momento…</p>
        )}
        {(state === 'done' || state === 'error') && (
          <div className="space-y-3">
            <p role={state === 'error' ? 'alert' : 'status'} className="text-sm font-semibold text-[var(--mty-text)]">
              {message}
            </p>
            {canRetry && (
              <button
                type="button"
                onClick={() => void run()}
                className="mr-4 rounded-full bg-[var(--mty-accent-soft)] px-4 py-2 text-sm font-semibold text-[var(--mty-text)] focus:outline-none focus:ring-2 focus:ring-[var(--mty-focus)]"
              >
                Intentar de nuevo
              </button>
            )}
            <Link to="/" className="text-sm underline">Volver a MonterreyRespira</Link>
          </div>
        )}
      </SurfaceCard>
    </Layout>
  );
}
