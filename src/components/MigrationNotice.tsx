import { useState } from 'react';
import { Check, Copy, RefreshCw } from 'lucide-react';
import sql000 from '../../supabase/migrations/000_schema_e_rls.sql?raw';
import sql001 from '../../supabase/migrations/001_viste_calcoli_mensili.sql?raw';
import sql002 from '../../supabase/migrations/002_funzioni_chiusura_e_mesi.sql?raw';
import sql003 from '../../supabase/migrations/003_indici_e_vincoli.sql?raw';
import sql004 from '../../supabase/migrations/004_apri_mese.sql?raw';
import sql005 from '../../supabase/migrations/005_eventi_versamento.sql?raw';
import sql006 from '../../supabase/migrations/006_riserva_versamento_e_ordine.sql?raw';
import sql007 from '../../supabase/migrations/007_conguaglio_dal_e_versamenti.sql?raw';
import sql008 from '../../supabase/migrations/008_calcolo_residuo_e_versamenti.sql?raw';

interface MigrationNoticeProps {
  message: string;
  onRetry: () => void;
}

const MIGRATIONS = [
  { id: '000', file: '000_schema_e_rls.sql', desc: 'Tabelle, is_member e policy RLS', sql: sql000 },
  { id: '001', file: '001_viste_calcoli_mensili.sql', desc: 'Viste di calcolo mensile, conguaglio esatto e bilancio', sql: sql001 },
  { id: '002', file: '002_funzioni_chiusura_e_mesi.sql', desc: 'Funzioni RPC di riepilogo e chiusura automatica', sql: sql002 },
  { id: '003', file: '003_indici_e_vincoli.sql', desc: 'Indici, vincoli di data e permessi minimi', sql: sql003 },
  { id: '004', file: '004_apri_mese.sql', desc: 'Apertura del mese e confronto della riserva salvata', sql: sql004 },
  { id: '005', file: '005_eventi_versamento.sql', desc: 'Tracciamento dei versamenti e ripristino della riserva successiva', sql: sql005 },
  { id: '006', file: '006_riserva_versamento_e_ordine.sql', desc: 'Riserva indipendente dal versamento e ordine alfabetico dei membri', sql: sql006 },
  { id: '007', file: '007_conguaglio_dal_e_versamenti.sql', desc: 'Data di avvio del conguaglio e versamenti parziali', sql: sql007 },
  { id: '008', file: '008_calcolo_residuo_e_versamenti.sql', desc: 'Residuo, riporto e credito di bilancio calcolati dai versamenti', sql: sql008 },
];

export function MigrationNotice({ message, onRetry }: MigrationNoticeProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [copyError, setCopyError] = useState<string | null>(null);

  async function handleCopy(id: string, sql: string) {
    setCopyError(null);
    try {
      await navigator.clipboard.writeText(sql);
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 2500);
    } catch {
      setCopyError('Impossibile copiare negli appunti. Apri il file direttamente dalla cartella supabase/migrations.');
    }
  }

  return (
    <section
      role="alert"
      className="rounded-2xl border border-amber-300 dark:border-amber-800/70 bg-amber-50/70 dark:bg-amber-950/30 p-5 sm:p-6 space-y-4"
    >
      <div className="space-y-1.5">
        <h2 className="text-base font-semibold text-amber-950 dark:text-amber-100">
          Migrazioni SQL di calcolo da eseguire su Supabase
        </h2>
        <p className="text-sm text-amber-900/90 dark:text-amber-200/90 leading-relaxed">
          {message}
        </p>
      </div>

      {copyError && (
        <p className="text-xs text-rose-700 dark:text-rose-300">{copyError}</p>
      )}

      <div className="divide-y divide-amber-200/80 dark:divide-amber-800/50 border-t border-b border-amber-200/80 dark:border-amber-800/50">
        {MIGRATIONS.map((m) => (
          <div
            key={m.id}
            className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 py-3"
          >
            <div className="min-w-0">
              <p className="font-mono text-xs sm:text-sm font-medium text-amber-950 dark:text-amber-100 truncate">
                {m.file}
              </p>
              <p className="text-xs text-amber-900/80 dark:text-amber-200/80 mt-0.5">
                {m.desc}
              </p>
            </div>
            <button
              type="button"
              onClick={() => handleCopy(m.id, m.sql)}
              className="min-h-[40px] px-3.5 rounded-lg border border-amber-300 dark:border-amber-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-amber-100/60 dark:hover:bg-slate-800 inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-600 cursor-pointer"
            >
              {copiedId === m.id ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
                  <span>Copiato</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Copia SQL</span>
                </>
              )}
            </button>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <p className="text-xs text-amber-900/80 dark:text-amber-200/80">
          I movimenti restano già utilizzabili nel frattempo nella sezione Movimenti.
        </p>
        <button
          type="button"
          onClick={onRetry}
          className="min-h-[40px] px-4 rounded-xl bg-amber-900 hover:bg-amber-950 dark:bg-amber-400 dark:hover:bg-amber-300 text-white dark:text-amber-950 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-600 cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Verifica di nuovo</span>
        </button>
      </div>
    </section>
  );
}
