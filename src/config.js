// Configurazione client Supabase (solo URL pubblico e chiave publishable/anon).
// Non inserire MAI la service_role key né password in questo file.
// La sicurezza è affidata interamente alla Row Level Security (RLS) di Postgres.

const rawUrl =
  import.meta.env.VITE_SUPABASE_URL || 'https://ozemvzmqbuxqrxpzvtrr.supabase.co';

const normalizedUrl = rawUrl.startsWith('http://') || rawUrl.startsWith('https://')
  ? rawUrl
  : `https://${rawUrl}`;

export const SUPABASE_CONFIG = {
  url: normalizedUrl,
  publishableKey:
    import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
    'sb_publishable__lx9icPYQQPBBL5trVGL8Q_fLReahBr',
};

export function isSupabaseConfigured() {
  const { url, publishableKey } = SUPABASE_CONFIG;
  return Boolean(
    url &&
      publishableKey &&
      !url.includes('TUO-PROGETTO') &&
      !publishableKey.includes('SOSTITUISCI')
  );
}
