// src/components/seo/Analytics.tsx
import { useEffect } from 'react';
import ReactGA from 'react-ga4';

/** Rutas con tokens de suscripción en la URL: nunca se mandan a analítica. */
const ANALYTICS_EXCLUDED_PREFIXES = ['/alertas/'];

function isAnalyticsExcludedPath(pathname: string) {
  return ANALYTICS_EXCLUDED_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

interface AnalyticsProps {
  trackingId?: string;
}

export const Analytics = ({ trackingId }: AnalyticsProps) => {
  useEffect(() => {
    if (!trackingId || isAnalyticsExcludedPath(window.location.pathname)) {
      return;
    }

    ReactGA.initialize(trackingId);
    ReactGA.send({ hitType: 'pageview', page: window.location.pathname + window.location.search });
  }, [trackingId]);

  return null;
};
