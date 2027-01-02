# Fondo Famiglia — Conguaglio Spese

Web app statica mobile-first in italiano per registrare e conguagliare le spese condivise della coppia per il figlio o la figlia, collegata direttamente a **Supabase (Postgres + Auth)**.

## Architettura

- **Front-end statico** in React + Vite + Tailwind CSS, senza server proprio.
- **Calcoli interamente lato database** tramite viste e funzioni SQL con `security_invoker = true` (nessuna formula duplicata nel browser).
- **Sicurezza**: nel client sono presenti solo l'URL del progetto e la chiave pubblica (`publishable` / `anon`). Nessuna `service_role` key, nessuna password, nessuna registrazione libera.

## Configurazione Supabase

1. Esegui in ordine nell'**SQL Editor** di Supabase i file nella cartella `supabase/migrations/`:
   - `000_schema_e_rls.sql`
   - `001_viste_calcoli_mensili.sql`
   - `002_funzioni_chiusura_e_mesi.sql`
   - `003_indici_e_vincoli.sql`
   - `004_apri_mese.sql`
   - `005_eventi_versamento.sql`
   - `006_riserva_versamento_e_ordine.sql`
   - `007_conguaglio_dal_e_versamenti.sql`
   - `008_calcolo_residuo_e_versamenti.sql`
   Il file `004_apri_mese.sql` va eseguito sul database: crea `apri_mese` e `confronta_riserva_mese`. Non ricalcola le chiusure già salvate.
   Il file `005_eventi_versamento.sql` crea la tabella eventi dei versamenti e aggiorna segna e annulla del conguaglio.
   Il file `006_riserva_versamento_e_ordine.sql` separa il versamento dalla riserva e ordina i membri per nome. Non modifica le riserve già salvate.
   Il file `007_conguaglio_dal_e_versamenti.sql` aggiunge la data di avvio del conguaglio e la tabella dei versamenti. Ricostruisce il versamento di settembre senza toccare movimenti e chiusure.
   Il file `008_calcolo_residuo_e_versamenti.sql` calcola residuo, riporto e credito di bilancio dai versamenti. Non legge e non scrive `versato_il`.
2. Copia `config.example.js` in `src/config.js` (oppure imposta le variabili d'ambiente `VITE_SUPABASE_URL` e `VITE_SUPABASE_PUBLISHABLE_KEY` in fase di build).

## Sviluppo locale

```bash
npm install
npm run build
```

## Pubblicazione su GitHub Pages

Il workflow `.github/workflows/pages.yml` costruisce l'app e la pubblica su:
https://ferio89-eng.github.io/PariApp/

Su Pages i percorsi usano la base `/PariApp/`. In locale resta `/`.

## Nota sulla privacy del repository

Non inserire dati personali reali, password o chiavi `service_role` nel codice, negli esempi o nei test.
