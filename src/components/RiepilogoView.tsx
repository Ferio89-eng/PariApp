import { useState, type FormEvent } from 'react';
import { CheckCircle2, RotateCcw, Plus } from 'lucide-react';
import type { SituazioneMese } from '../types/finance';
import {
  formatCurrency,
  formatSignedCurrency,
  formatDateIT,
  formatMonthLabel,
  formatAmountInput,
  parseSignedAmount,
  todayIso,
} from '../lib/format';

interface RiepilogoViewProps {
  situazione: SituazioneMese;
  onSegnaVersato: (dataVersamento: string) => Promise<void>;
  onAnnullaVersato: () => Promise<void>;
  onImpostaRiserva: (riserva: number) => Promise<void>;
  onOpenNewMovimento: () => void;
  onGoToMovimenti: () => void;
  busyAction: boolean;
}

export function RiepilogoView({
  situazione,
  onSegnaVersato,
  onAnnullaVersato,
  onImpostaRiserva,
  onOpenNewMovimento,
  onGoToMovimenti,
  busyAction,
}: RiepilogoViewProps) {
  const [dataVersamento, setDataVersamento] = useState(todayIso());
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [confirmUndo, setConfirmUndo] = useState(false);
  const [undoError, setUndoError] = useState<string | null>(null);

  const [editingRiserva, setEditingRiserva] = useState(false);
  const [riservaInput, setRiservaInput] = useState('');
  const [riservaError, setRiservaError] = useState<string | null>(null);
  const [confirmRicalcola, setConfirmRicalcola] = useState(false);

  const hasConguaglio =
    situazione.conguaglio_totale_importo > 0 &&
    Boolean(situazione.debitore_nome) &&
    Boolean(situazione.creditore_nome);

  const hasRiporto =
    situazione.riporto_importo > 0 &&
    Boolean(situazione.mese_precedente) &&
    !situazione.versato_il_precedente;

  const hasContributi = situazione.totale_contributi > 0;

  async function handleConfirmVersato(e: FormEvent) {
    e.preventDefault();
    await onSegnaVersato(dataVersamento || todayIso());
    setShowDatePicker(false);
  }

  async function handleConfirmUndo() {
    setUndoError(null);
    try {
      await onAnnullaVersato();
      setConfirmUndo(false);
    } catch (err) {
      setUndoError(err instanceof Error ? err.message : 'Impossibile annullare il versamento.');
    }
  }

  function startEditRiserva() {
    setRiservaError(null);
    setRiservaInput(formatAmountInput(situazione.riserva_iniziale));
    setEditingRiserva(true);
  }

  async function handleSaveRiserva(e: FormEvent) {
    e.preventDefault();
    setRiservaError(null);
    const parsed = parseSignedAmount(riservaInput);
    if (parsed.error || parsed.value === null) {
      setRiservaError(parsed.error ?? 'Valore non valido.');
      return;
    }
    await onImpostaRiserva(parsed.value);
    setEditingRiserva(false);
  }

  async function handleRicalcolaRiserva() {
    if (situazione.riserva_attesa === null) return;
    await onImpostaRiserva(situazione.riserva_attesa);
    setConfirmRicalcola(false);
  }

  return (
    <div className="space-y-8">
      {/* Ancora principale: frase chiave del conguaglio + azione versamento */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 sm:p-8">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="space-y-2.5 min-w-0">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Conguaglio di {formatMonthLabel(situazione.mese)}
            </p>

            {hasConguaglio ? (
              <div className="space-y-1">
                <p className="text-lg sm:text-xl font-medium text-slate-700 dark:text-slate-200">
                  <span className="font-semibold text-slate-900 dark:text-white">
                    {situazione.debitore_nome}
                  </span>{' '}
                  versa a{' '}
                  <span className="font-semibold text-slate-900 dark:text-white">
                    {situazione.creditore_nome}
                  </span>
                </p>
                <p className="font-display text-4xl sm:text-5xl font-semibold tracking-tight text-slate-900 dark:text-white tabular-nums">
                  {formatCurrency(situazione.conguaglio_totale_importo)}
                </p>
              </div>
            ) : (
              <div className="space-y-1">
                <p className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-slate-900 dark:text-white">
                  Pari
                </p>
                <p className="text-sm text-slate-600 dark:text-slate-400 tabular-nums">
                  Nessun conguaglio da versare ({formatCurrency(0)}).
                </p>
              </div>
            )}

            {/* Riporto mese precedente & quota del solo mese */}
            <div className="pt-1 space-y-1 text-sm text-slate-600 dark:text-slate-400">
              {hasRiporto && situazione.mese_precedente && (
                <p className="tabular-nums">
                  Include riporto da{' '}
                  <span className="font-medium text-slate-800 dark:text-slate-200">
                    {formatMonthLabel(situazione.mese_precedente)}
                  </span>{' '}
                  non versato:{' '}
                  <span className="font-mono font-medium text-amber-700 dark:text-amber-400">
                    {formatCurrency(situazione.riporto_importo)}
                  </span>
                  {situazione.riporto_debitore_nome && situazione.riporto_creditore_nome
                    ? ` (${situazione.riporto_debitore_nome} → ${situazione.riporto_creditore_nome})`
                    : ''}
                </p>
              )}

              {hasRiporto && situazione.delta_mese_importo > 0 && (
                <p className="tabular-nums">
                  Quota del solo mese corrente:{' '}
                  <span className="font-mono font-medium text-slate-800 dark:text-slate-200">
                    {formatCurrency(situazione.delta_mese_importo)}
                  </span>
                  {situazione.delta_mese_debitore_nome && situazione.delta_mese_creditore_nome
                    ? ` (${situazione.delta_mese_debitore_nome} → ${situazione.delta_mese_creditore_nome})`
                    : ''}
                </p>
              )}

              {!hasRiporto && situazione.numero_movimenti === 0 && (
                <p>Nessun movimento registrato in questo mese di competenza.</p>
              )}
            </div>
          </div>

          {/* Azione chiusura / stato versamento */}
          <div className="shrink-0 flex flex-col items-stretch sm:items-start lg:items-end gap-3">
            {situazione.versato_il ? (
              <div className="space-y-2.5 w-full sm:w-auto lg:text-right">
                <div className="inline-flex items-center gap-2 text-sm font-medium text-emerald-700 dark:text-emerald-400">
                  <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Versato il {formatDateIT(situazione.versato_il)}</span>
                </div>

                {!confirmUndo ? (
                  <div>
                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={() => {
                        setUndoError(null);
                        setConfirmUndo(true);
                      }}
                      className="min-h-[44px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 dark:focus-visible:ring-teal-400 cursor-pointer disabled:opacity-60"
                    >
                      <RotateCcw className="w-4 h-4" aria-hidden="true" />
                      <span>Annulla versamento</span>
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center gap-2 lg:justify-end">
                    <span className="text-xs text-slate-600 dark:text-slate-400">
                      Confermi?
                    </span>
                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={handleConfirmUndo}
                      className="min-h-[40px] px-3.5 rounded-lg bg-rose-700 hover:bg-rose-800 text-white text-xs font-semibold transition-colors whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 cursor-pointer disabled:opacity-60"
                    >
                      {busyAction ? 'Salvataggio…' : 'Sì, annulla'}
                    </button>
                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={() => setConfirmUndo(false)}
                      className="min-h-[40px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 cursor-pointer"
                    >
                      No
                    </button>
                  </div>
                )}
                {undoError && (
                  <p role="alert" className="text-xs text-rose-700 dark:text-rose-400 leading-snug">
                    {undoError}
                  </p>
                )}
              </div>
            ) : !showDatePicker ? (
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  disabled={busyAction}
                  onClick={() => {
                    setDataVersamento(todayIso());
                    setShowDatePicker(true);
                  }}
                  className="min-h-[48px] px-5 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-400 dark:hover:bg-teal-300 text-white dark:text-teal-950 font-semibold text-sm transition-colors whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-teal-600 dark:focus-visible:ring-teal-400 dark:focus-visible:ring-offset-slate-900 cursor-pointer disabled:opacity-60"
                >
                  Segna come versato
                </button>
              </div>
            ) : (
              <form
                onSubmit={handleConfirmVersato}
                className="flex flex-col sm:flex-row sm:items-end gap-2.5 w-full sm:w-auto"
              >
                <div className="space-y-1">
                  <label
                    htmlFor="data-versamento-input"
                    className="block text-xs font-medium text-slate-600 dark:text-slate-300"
                  >
                    Data versamento
                  </label>
                  <input
                    id="data-versamento-input"
                    type="date"
                    required
                    value={dataVersamento}
                    onChange={(e) => setDataVersamento(e.target.value)}
                    className="min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 tabular-nums focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 dark:focus-visible:ring-teal-400"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="submit"
                    disabled={busyAction}
                    className="min-h-[44px] px-4 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-400 dark:hover:bg-teal-300 text-white dark:text-teal-950 font-semibold text-sm whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 cursor-pointer disabled:opacity-60"
                  >
                    {busyAction ? 'Salvataggio…' : 'Conferma'}
                  </button>
                  <button
                    type="button"
                    disabled={busyAction}
                    onClick={() => setShowDatePicker(false)}
                    className="min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 cursor-pointer"
                  >
                    Annulla
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      </section>

      {/* Sintesi di cassa del mese */}
      <section aria-labelledby="cassa-heading" className="space-y-3">
        <div className="flex items-center justify-between gap-4">
          <h2
            id="cassa-heading"
            className="text-sm font-semibold text-slate-900 dark:text-slate-100"
          >
            Fondo cassa del mese
          </h2>
          <button
            type="button"
            onClick={onGoToMovimenti}
            className="text-xs font-medium text-teal-700 hover:text-teal-800 dark:text-teal-400 dark:hover:text-teal-300 hover:underline whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 rounded cursor-pointer"
          >
            Vedi movimenti ({situazione.numero_movimenti})
          </button>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 border-t border-b border-slate-200 dark:border-slate-800 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-slate-800">
          <div className="py-4 pr-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs text-slate-500 dark:text-slate-400">Riserva iniziale</p>
              {!editingRiserva && (
                <button
                  type="button"
                  onClick={startEditRiserva}
                  className="text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 rounded cursor-pointer"
                >
                  Modifica
                </button>
              )}
            </div>
            {editingRiserva ? (
              <form onSubmit={handleSaveRiserva} className="mt-2 space-y-2">
                <label htmlFor="riserva-input" className="sr-only">
                  Riserva iniziale in euro
                </label>
                <input
                  id="riserva-input"
                  type="text"
                  inputMode="decimal"
                  value={riservaInput}
                  onChange={(e) => setRiservaInput(e.target.value)}
                  placeholder="0,00"
                  className="w-full min-h-[40px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 font-mono text-sm text-slate-900 dark:text-slate-100 tabular-nums focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
                />
                {riservaError && (
                  <p className="text-xs text-rose-700 dark:text-rose-400">{riservaError}</p>
                )}
                <div className="flex items-center gap-1.5">
                  <button
                    type="submit"
                    disabled={busyAction}
                    className="min-h-[34px] px-2.5 rounded-lg bg-teal-700 dark:bg-teal-400 text-white dark:text-teal-950 text-xs font-semibold cursor-pointer"
                  >
                    Salva
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingRiserva(false)}
                    className="min-h-[34px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-300 cursor-pointer"
                  >
                    Annulla
                  </button>
                </div>
              </form>
            ) : (
              <p className="mt-1 font-mono text-lg sm:text-xl font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                {formatCurrency(situazione.riserva_iniziale)}
              </p>
            )}
            {situazione.riserva_divergente && situazione.riserva_attesa !== null && !editingRiserva && (
              <div className="mt-2 space-y-1.5">
                <p className="text-xs text-amber-800 dark:text-amber-300 leading-snug">
                  La riserva salvata differisce dal fondo cassa del mese precedente (
                  {formatCurrency(situazione.riserva_attesa)}).
                </p>
                {!confirmRicalcola ? (
                  <button
                    type="button"
                    disabled={busyAction}
                    onClick={() => setConfirmRicalcola(true)}
                    className="text-xs font-medium text-amber-800 dark:text-amber-300 hover:underline cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-600 rounded"
                  >
                    Ricalcola riserva
                  </button>
                ) : (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs text-slate-600 dark:text-slate-400">Confermi?</span>
                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={() => void handleRicalcolaRiserva()}
                      className="min-h-[32px] px-2.5 rounded-lg bg-amber-800 text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
                    >
                      {busyAction ? 'Salvataggio…' : 'Sì, ricalcola'}
                    </button>
                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={() => setConfirmRicalcola(false)}
                      className="min-h-[32px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs cursor-pointer"
                    >
                      No
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="py-4 pl-4 lg:px-5">
            <p className="text-xs text-slate-500 dark:text-slate-400">Entrate e contributi</p>
            <p className="mt-1 font-mono text-lg sm:text-xl font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
              {formatCurrency(situazione.totale_entrate + situazione.totale_contributi)}
            </p>
            {hasContributi && (
              <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                di cui contributi {formatCurrency(situazione.totale_contributi)}
              </p>
            )}
          </div>

          <div className="py-4 pr-4 lg:px-5">
            <p className="text-xs text-slate-500 dark:text-slate-400">Spese del mese</p>
            <p className="mt-1 font-mono text-lg sm:text-xl font-semibold text-rose-700 dark:text-rose-400 tabular-nums">
              {formatCurrency(situazione.totale_spese)}
            </p>
          </div>

          <div className="py-4 pl-4 lg:pl-5">
            <p className="text-xs text-slate-500 dark:text-slate-400">Fondo cassa chiusura</p>
            <p className="mt-1 font-mono text-lg sm:text-xl font-semibold text-slate-900 dark:text-white tabular-nums">
              {formatCurrency(situazione.fondo_cassa)}
            </p>
          </div>
        </div>
      </section>

      {/* Dettaglio per persona */}
      <section aria-labelledby="persone-heading" className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2
            id="persone-heading"
            className="text-sm font-semibold text-slate-900 dark:text-slate-100"
          >
            Dettaglio per persona
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            Spesa netta da dividere: {formatCurrency(situazione.spesa_netta_da_dividere)}
          </p>
        </div>

        {situazione.dettaglio_persone.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 text-sm text-slate-600 dark:text-slate-400">
            Nessun membro configurato per questo fondo.
          </div>
        ) : (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            {/* Desktop table */}
            <div className="hidden sm:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                    <th scope="col" className="py-3.5 px-5">Persona</th>
                    <th scope="col" className="py-3.5 px-4 text-right">Speso</th>
                    <th scope="col" className="py-3.5 px-4 text-right">Incassato</th>
                    <th scope="col" className="py-3.5 px-4 text-right">Netto</th>
                    <th scope="col" className="py-3.5 px-4 text-right">Quota</th>
                    <th scope="col" className="py-3.5 px-5 text-right">Delta mese</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
                  {situazione.dettaglio_persone.map((p) => {
                    const deltaClass =
                      p.delta > 0
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : p.delta < 0
                        ? 'text-rose-700 dark:text-rose-400'
                        : 'text-slate-600 dark:text-slate-400';

                    return (
                      <tr key={p.user_id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                        <td className="py-4 px-5">
                          <span className="font-semibold text-slate-900 dark:text-slate-100">
                            {p.nome}
                          </span>
                          {p.contributi > 0 && (
                            <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                              Contributi: {formatCurrency(p.contributi)} (fuori quota)
                            </p>
                          )}
                        </td>
                        <td className="py-4 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                          {formatCurrency(p.speso)}
                        </td>
                        <td className="py-4 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                          {formatCurrency(p.incassato)}
                        </td>
                        <td className="py-4 px-4 text-right font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                          {formatCurrency(p.netto)}
                        </td>
                        <td className="py-4 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                          {formatCurrency(p.quota)}
                        </td>
                        <td className={`py-4 px-5 text-right font-mono tabular-nums font-semibold ${deltaClass}`}>
                          {formatSignedCurrency(p.delta)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile stacked rows */}
            <div className="sm:hidden divide-y divide-slate-200 dark:divide-slate-800">
              {situazione.dettaglio_persone.map((p) => {
                const deltaClass =
                  p.delta > 0
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : p.delta < 0
                    ? 'text-rose-700 dark:text-rose-400'
                    : 'text-slate-600 dark:text-slate-400';

                return (
                  <div key={p.user_id} className="p-4 space-y-3">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="font-semibold text-base text-slate-900 dark:text-slate-100">
                        {p.nome}
                      </span>
                      <span className={`font-mono text-base font-semibold tabular-nums ${deltaClass}`}>
                        {formatSignedCurrency(p.delta)}
                      </span>
                    </div>
                    <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
                      <div className="flex justify-between gap-2">
                        <dt className="text-slate-500 dark:text-slate-400">Speso</dt>
                        <dd className="font-mono tabular-nums text-slate-800 dark:text-slate-200">
                          {formatCurrency(p.speso)}
                        </dd>
                      </div>
                      <div className="flex justify-between gap-2">
                        <dt className="text-slate-500 dark:text-slate-400">Incassato</dt>
                        <dd className="font-mono tabular-nums text-slate-800 dark:text-slate-200">
                          {formatCurrency(p.incassato)}
                        </dd>
                      </div>
                      <div className="flex justify-between gap-2">
                        <dt className="text-slate-500 dark:text-slate-400">Netto</dt>
                        <dd className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                          {formatCurrency(p.netto)}
                        </dd>
                      </div>
                      <div className="flex justify-between gap-2">
                        <dt className="text-slate-500 dark:text-slate-400">Quota</dt>
                        <dd className="font-mono tabular-nums text-slate-800 dark:text-slate-200">
                          {formatCurrency(p.quota)}
                        </dd>
                      </div>
                    </dl>
                    {p.contributi > 0 && (
                      <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                        Contributi di appianamento: {formatCurrency(p.contributi)} (non inclusi nella quota)
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Delta positivo: ha anticipato più della sua quota e deve ricevere denaro.
          </p>
          {situazione.numero_movimenti === 0 && (
            <button
              type="button"
              onClick={onOpenNewMovimento}
              className="min-h-[40px] px-4 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Aggiungi primo movimento</span>
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
