// Modello di configurazione pubblica per il repository.
// Copia questi valori in src/config.js (o imposta le variabili d'ambiente
// VITE_SUPABASE_URL e VITE_SUPABASE_PUBLISHABLE_KEY in fase di build).
//
// IMPORTANTE: qui vanno inseriti SOLO l'URL del progetto e la chiave pubblica
// (anon / publishable). Non inserire MAI la service_role key né password.
// La sicurezza dei dati è garantita dalla Row Level Security (RLS) su Supabase.

export const SUPABASE_CONFIG = {
  url: 'https://TUO-PROGETTO.supabase.co',
  publishableKey: 'sb_publishable_SOSTITUISCI_CON_LA_TUA_CHIAVE',
};
