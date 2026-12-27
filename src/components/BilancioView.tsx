import { CheckCircle2, AlertTriangle } from 'lucide-react';
import type { SituazioneMese } from '../types/finance';
import { formatCurrency, formatMonthLabel } from '../lib/format';

interface BilancioViewProps {
  situazione: SituazioneMese;
}

export function BilancioView({ situazione }: BilancioViewProps) {
  const ce = situazione.conto_economico;
  const sp = situazione.stato_patrimoniale;
  const differenza = Math.round((sp.totale_attivita - sp.totale_passivita_e_netto) * 100) / 100;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Prospetti contabili calcolati dal database per{' '}
          <span className="font-medium text-slate-900 dark:text-slate-100">
            {formatMonthLabel(situazione.mese)}
          </span>
          .
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        {/* Conto Economico */}
        <section
          aria-labelledby="ce-heading"
          className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 flex flex-col justify-between"
        >
          <div className="space-y-5">
            <header className="space-y-1 border-b border-slate-200 dark:border-slate-800 pb-4">
              <h2
                id="ce-heading"
                className="font-display text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100"
              >
                Conto economico
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Ricavi (entrate + contributi) meno costi (spese) del mese
              </p>
            </header>

            <div className="space-y-4">
              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Ricavi
                </p>
                <dl className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
                  <div className="py-2.5 flex items-baseline justify-between gap-4">
                    <dt className="text-slate-700 dark:text-slate-300">Entrate</dt>
                    <dd className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                      {formatCurrency(ce.entrate)}
                    </dd>
                  </div>
                  <div className="py-2.5 flex items-baseline justify-between gap-4">
                    <dt className="text-slate-700 dark:text-slate-300">
                      Contributi di appianamento
                    </dt>
                    <dd className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                      {formatCurrency(ce.contributi)}
                    </dd>
                  </div>
                  <div className="py-2.5 flex items-baseline justify-between gap-4 font-semibold">
                    <dt className="text-slate-900 dark:text-slate-100">Totale ricavi</dt>
                    <dd className="font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                      {formatCurrency(ce.ricavi)}
                    </dd>
                  </div>
                </dl>
              </div>

              <div className="space-y-2 pt-2">
                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Costi
                </p>
                <dl className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
                  <div className="py-2.5 flex items-baseline justify-between gap-4 font-semibold">
                    <dt className="text-slate-900 dark:text-slate-100">Totale spese</dt>
                    <dd className="font-mono tabular-nums text-rose-700 dark:text-rose-400">
                      {formatCurrency(ce.costi)}
                    </dd>
                  </div>
                </dl>
              </div>
            </div>
          </div>

          <div className="mt-6 pt-4 border-t border-slate-300 dark:border-slate-700 flex items-baseline justify-between gap-4">
            <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Utile netto del mese
            </span>
            <span
              className={`font-mono text-xl font-semibold tabular-nums ${
                ce.utile_netto > 0
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : ce.utile_netto < 0
                  ? 'text-rose-700 dark:text-rose-400'
                  : 'text-slate-900 dark:text-slate-100'
              }`}
            >
              {formatCurrency(ce.utile_netto)}
            </span>
          </div>
        </section>

        {/* Stato Patrimoniale */}
        <section
          aria-labelledby="sp-heading"
          className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 flex flex-col justify-between"
        >
          <div className="space-y-5">
            <header className="space-y-1 border-b border-slate-200 dark:border-slate-800 pb-4">
              <h2
                id="sp-heading"
                className="font-display text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100"
              >
                Stato patrimoniale
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Attività uguali a passività più patrimonio netto (include il riporto)
              </p>
            </header>

            <div className="space-y-4">
              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Attività
                </p>
                <dl className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
                  <div className="py-2.5 flex items-baseline justify-between gap-4">
                    <dt className="text-slate-700 dark:text-slate-300">Fondo cassa</dt>
                    <dd className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                      {formatCurrency(sp.fondo_cassa)}
                    </dd>
                  </div>
                  <div className="py-2.5 flex items-baseline justify-between gap-4">
                    <dt className="text-slate-700 dark:text-slate-300">{sp.credito_etichetta}</dt>
                    <dd className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                      {formatCurrency(sp.crediti)}
                    </dd>
                  </div>
                  <div className="py-2.5 flex items-baseline justify-between gap-4 font-semibold">
                    <dt className="text-slate-900 dark:text-slate-100">Totale attività</dt>
                    <dd className="font-mono tabular-nums text-slate-900 dark:text-white">
                      {formatCurrency(sp.totale_attivita)}
                    </dd>
                  </div>
                </dl>
              </div>

              <div className="space-y-2 pt-2">
                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Passività e netto
                </p>
                <dl className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
                  <div className="py-2.5 flex items-baseline justify-between gap-4">
                    <dt className="text-slate-700 dark:text-slate-300">{sp.debito_etichetta}</dt>
                    <dd className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                      {formatCurrency(sp.debiti)}
                    </dd>
                  </div>
                  <div className="py-2.5 flex items-baseline justify-between gap-4">
                    <dt className="text-slate-700 dark:text-slate-300">Riserva iniziale</dt>
                    <dd className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                      {formatCurrency(sp.riserva_iniziale)}
                    </dd>
                  </div>
                  <div className="py-2.5 flex items-baseline justify-between gap-4">
                    <dt className="text-slate-700 dark:text-slate-300">Utile netto</dt>
                    <dd className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                      {formatCurrency(sp.utile_netto)}
                    </dd>
                  </div>
                  <div className="py-2.5 flex items-baseline justify-between gap-4 font-semibold">
                    <dt className="text-slate-900 dark:text-slate-100">
                      Totale passività e netto
                    </dt>
                    <dd className="font-mono tabular-nums text-slate-900 dark:text-white">
                      {formatCurrency(sp.totale_passivita_e_netto)}
                    </dd>
                  </div>
                </dl>
              </div>
            </div>
          </div>

          <div className="mt-6 pt-4 border-t border-slate-300 dark:border-slate-700 flex items-center gap-2 text-sm">
            {sp.quadra ? (
              <>
                <CheckCircle2
                  className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0"
                  aria-hidden="true"
                />
                <span className="font-medium text-emerald-700 dark:text-emerald-400">
                  Bilancio in pareggio
                </span>
                <span className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums ml-auto">
                  scarto {formatCurrency(0)}
                </span>
              </>
            ) : (
              <>
                <AlertTriangle
                  className="w-4 h-4 text-rose-700 dark:text-rose-400 shrink-0"
                  aria-hidden="true"
                />
                <span className="font-medium text-rose-700 dark:text-rose-400">
                  Attenzione: scarto di {formatCurrency(differenza)}
                </span>
              </>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
