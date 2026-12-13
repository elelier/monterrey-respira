/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL: string
  readonly VITE_SUPABASE_ANON_KEY: string
  readonly VITE_GOOGLE_ANALYTICS_ID: string
  readonly VITE_ADSENSE_CLIENT_ID: string
  readonly VITE_ADSENSE_ENABLED: string
  readonly VITE_CORE_DB_SUPABASE_URL?: string
  readonly VITE_CORE_DB_SUPABASE_PUBLISHABLE_KEY?: string
  readonly VITE_CORE_SPACE_KEY?: string
  readonly VITE_CORE_APP_KEY?: string
  readonly VITE_FEEDBACK_SIGNAL_ENABLED?: string
  readonly VITE_ALERTS_SUBSCRIBE_ENABLED?: string
  // más variables de entorno...
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
