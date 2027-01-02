import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { CheckCircle2, Plus, Trash2 } from 'lucide-react';
import type { Membro, SituazioneMese, VersamentoInput } from '../types/finance';
import { meseImputazioneDefault, residuoOggi } from '../lib/api';
import {
  formatCurrency,
  formatSignedCurrency,
  formatDateIT,
  formatMonthLabel,
  formatAmountInput,
  parsePositiveAmount,
  parseSignedAmount,
  shiftMonth,
  todayIso,
  currentMonthIso,
} from '../lib/format';

interface RiepilogoViewProps {
  situazione: SituazioneMese;
  membri: Membro[];
  onRegistraVersamento: (input: Omit<VersamentoInput, 'fondo_id'>) => Promise<void>;
  onEliminaVersamento: (id: string) => Promise<void>;
  onImpostaRiserva: (riserva: number) => Promise<void>;
  onOpenNewMovimento: () => void;
  onGoToMovimenti: () => void;
  busyAction: boolean;
}

export function RiepilogoView({
  situazione,
  membri,
  onRegistraVersamento,
  onEliminaVersamento,
  onImpostaRiserva,
  onOpenNewMovimento,
  onGoToMovimenti,
  busyAction,
}: RiepilogoViewProps) {
  const proposta = situazione.proposta;
  const [dataVersamento, setDataVersamento] = useState(todayIso());
  const [importoVersamento, setImportoVersamento] = useState('');
  const [daId, setDaId] = useState(proposta.da ?? '');
  const [aId, setAId] = useState(proposta.a ?? '');
  const [meseImputazione, setMeseImputazione] = useState(proposta.mese ?? situazione.mese);
  const [erroreVersamento, setErroreVersamento] = useState<string | null>(null);
  const [eliminaId, setEliminaId] = useState<string | null>(null);

  const [editingRiserva, setEditingRiserva] = useState(false);
  const [riservaInput, setRiservaInput] = useState('');
  const [riservaError, setRiservaError] = useState<string | null>(null);
  const [confirmRicalcola, setConfirmRicalcola] = useState(false);

  const hasConguaglio =
    situazione.conguaglio_attivo &&
    situazione.residuo_importo > 0 &&
    Boolean(situazione.debitore_nome) &&
    Boolean(situazione.creditore_nome);

  const hasRiporto =
    situazione.conguaglio_attivo &&
    situazione.riporto_importo > 0 &&
    Boolean(situazione.mese_precedente);

  const hasContributi = situazione.totale_contributi > 0;

  const mesiImputazione = useMemo(() => {
    const inizio = situazione.conguaglio_dal ?? situazione.mese;
    let fine = currentMonthIso();
    if (situazione.mese > fine) fine = situazione.mese;
    if (meseImputazione > fine) fine = meseImputazione;
    const mesi: string[] = [];
    let cursore = inizio <= meseImputazione ? inizio : meseImputazione;
    while (cursore <= fine) {
      mesi.push(cursore);
      cursore = shiftMonth(cursore, 1);
    }
    return mesi;
  }, [situazione.conguaglio_dal, situazione.mese, meseImputazione]);

  useEffect(() => {
    setDaId(situazione.proposta.da ?? '');
    setAId(situazione.proposta.a ?? '');
    setMeseImputazione(situazione.proposta.mese ?? situazione.mese);
    setImportoVersamento(
      situazione.proposta.importo > 0 ? formatAmountInput(situazione.proposta.importo) : ''
    );
    setDataVersamento(todayIso());
    setErroreVersamento(null);
    setEliminaId(null);
  }, [situazione.mese, situazione.proposta.da, situazione.proposta.mese, situazione.residuo_m1]);

  async function aggiornaImputazione(nuovoDa: string) {
    setDaId(nuovoDa);
    const altro = membri.find((m) => m.user_id !== nuovoDa);
    setAId(altro?.user_id ?? '');
    try {
      const mese = await meseImputazioneDefault(situazione.fondo_id, nuovoDa, situazione.mese);
      if (mese) {
        setMeseImputazione(mese);
        const residuo = await residuoOggi(situazione.fondo_id, mese);
        setImportoVersamento(formatAmountInput(Math.abs(residuo)));
      }
    } catch (err) {
      setErroreVersamento(err instanceof Error ? err.message : 'Impossibile proporre il mese.');
    }
  }

  async function handleVersaTutto() {
    setErroreVersamento(null);
    const mese = meseImputazione || situazione.proposta.mese || situazione.mese;
    try {
      const residuo = await residuoOggi(situazione.fondo_id, mese);
      setImportoVersamento(formatAmountInput(Math.abs(residuo)));
      setDataVersamento(todayIso());
    } catch (err) {
      setErroreVersamento(err instanceof Error ? err.message : 'Impossibile leggere il residuo.');
    }
  }

  async function handleRegistra(e: FormEvent) {
    e.preventDefault();
    setErroreVersamento(null);
    const parsed = parsePositiveAmount(importoVersamento);
    if (parsed.error || parsed.value === null) {
      setErroreVersamento(parsed.error ?? 'Importo non valido.');
      return;
    }
    if (!daId || !aId || !meseImputazione) {
      setErroreVersamento('Indica chi versa, chi riceve e il mese di imputazione.');
      return;
    }
    try {
      await onRegistraVersamento({
        data: dataVersamento || todayIso(),
        mese: meseImputazione,
        importo: parsed.value,
        da: daId,
        a: aId,
      });
    } catch (err) {
      setErroreVersamento(err instanceof Error ? err.message : 'Versamento non registrato.');
    }
  }

  async function handleElimina(id: string) {
    setErroreVersamento(null);
    try {
      await onEliminaVersamento(id);
      setEliminaId(null);
    } catch (err) {
      setErroreVersamento(err instanceof Error ? err.message : 'Impossibile eliminare il versamento.');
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

            {situazione.mese_prima_avvio ? (
              <div className="space-y-1">
                <p className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-white">
                  Mese precedente all&apos;avvio del conguaglio
                </p>
                <p className="text-sm text-slate-600 dark:text-slate-400">
                  Il conguaglio parte da {formatMonthLabel(situazione.conguaglio_dal ?? situazione.mese)}.
                  Movimenti, conto economico, fondo cassa e riserva restano visibili.
                </p>
              </div>
            ) : hasConguaglio ? (
              <div className="space-y-1">
                <p className="text-lg sm:text-xl font-medium text-slate-700 dark:text-slate-200">
                  <span className="font-semibold text-slate-900 dark:text-white">
                    {situazione.debitore_nome}
                  </span>{' '}
                  versa a{' '}
                  <span className="font-semibold text-slate-900 dark:text-white">
                    {situazione.creditore_nome}
                  </span>{' '}
                  <span className="font-semibold text-slate-900 dark:text-white tabular-nums">
                    {formatCurrency(situazione.residuo_importo)}
                  </span>
                </p>
                <p className="font-display text-4xl sm:text-5xl font-semibold tracking-tight text-slate-900 dark:text-white tabular-nums">
                  {formatCurrency(situazione.residuo_importo)}
                </p>
                <p className="text-sm text-slate-600 dark:text-slate-400 tabular-nums">
                  Versati finora: {formatCurrency(situazione.versato_finora)} di{' '}
                  {formatCurrency(situazione.dovuto_mese)}. Restano{' '}
                  {formatCurrency(situazione.resta)}.
                </p>
              </div>
            ) : (
              <div className="space-y-1">
                <p className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-slate-900 dark:text-white">
                  In pari
                </p>
                <p className="text-sm text-slate-600 dark:text-slate-400 tabular-nums">
                  Versati finora: {formatCurrency(situazione.versato_finora)} di{' '}
                  {formatCurrency(situazione.dovuto_mese)}. Restano {formatCurrency(0)}.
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
                  {situazione.riporto_debitore_nome && situazione.riporto_creditore_nome
                    ? `: ${situazione.riporto_debitore_nome} versa a ${situazione.riporto_creditore_nome} ${formatCurrency(situazione.riporto_importo)}`
                    : `: ${formatCurrency(situazione.riporto_importo)}`}
                </p>
              )}

              {hasRiporto && situazione.delta_mese_importo > 0 && (
                <p className="tabular-nums">
                  Quota del solo mese corrente:{' '}
                  {situazione.delta_mese_debitore_nome && situazione.delta_mese_creditore_nome
                    ? `${situazione.delta_mese_debitore_nome} versa a ${situazione.delta_mese_creditore_nome} ${formatCurrency(situazione.delta_mese_importo)}`
                    : formatCurrency(situazione.delta_mese_importo)}
                </p>
              )}

              {!hasRiporto && situazione.numero_movimenti === 0 && (
                <p>Nessun movimento registrato in questo mese di competenza.</p>
              )}
            </div>
          </div>
        </div>

        {situazione.conguaglio_attivo && (
          <div className="mt-6 pt-6 border-t border-slate-200 dark:border-slate-800 space-y-4">
            {situazione.in_pari && (
              <p className="inline-flex items-center gap-2 text-sm font-medium text-emerald-700 dark:text-emerald-400">
                <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>In pari</span>
              </p>
            )}

            {hasConguaglio && (
              <form onSubmit={handleRegistra} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label htmlFor="versamento-data" className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                    Data
                  </label>
                  <input
                    id="versamento-data"
                    type="date"
                    required
                    value={dataVersamento}
                    onChange={(e) => setDataVersamento(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm tabular-nums focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="versamento-importo" className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                    Importo
                  </label>
                  <input
                    id="versamento-importo"
                    type="text"
                    inputMode="decimal"
                    required
                    value={importoVersamento}
                    onChange={(e) => setImportoVersamento(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm tabular-nums focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="versamento-da" className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                    Chi versa
                  </label>
                  <select
                    id="versamento-da"
                    value={daId}
                    onChange={(e) => void aggiornaImputazione(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
                  >
                    {membri.map((m) => (
                      <option key={m.user_id} value={m.user_id}>
                        {m.nome}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label htmlFor="versamento-a" className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                    Chi riceve
                  </label>
                  <select
                    id="versamento-a"
                    value={aId}
                    onChange={(e) => setAId(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
                  >
                    {membri.map((m) => (
                      <option key={m.user_id} value={m.user_id}>
                        {m.nome}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1 sm:col-span-2">
                  <label htmlFor="versamento-mese" className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                    Mese di imputazione
                  </label>
                  <select
                    id="versamento-mese"
                    required
                    value={meseImputazione}
                    onChange={(e) => setMeseImputazione(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
                  >
                    {mesiImputazione.map((mese) => (
                      <option key={mese} value={mese}>
                        {formatMonthLabel(mese)}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-2 flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={busyAction}
                    onClick={() => void handleVersaTutto()}
                    className="min-h-[44px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-60"
                  >
                    Versa tutto il residuo
                  </button>
                  <button
                    type="submit"
                    disabled={busyAction}
                    className="min-h-[44px] px-4 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-400 dark:hover:bg-teal-300 text-white dark:text-teal-950 font-semibold text-sm cursor-pointer disabled:opacity-60"
                  >
                    {busyAction ? 'Salvataggio…' : 'Registra versamento'}
                  </button>
                </div>
              </form>
            )}

            {erroreVersamento && (
              <p role="alert" className="text-sm text-rose-700 dark:text-rose-400 leading-snug">
                {erroreVersamento}
              </p>
            )}

            {situazione.versamenti.length > 0 && (
              <div className="space-y-2">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Versamenti del mese
                </h3>
                <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                  {situazione.versamenti.map((v) => (
                    <li key={v.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-sm">
                      <span className="tabular-nums text-slate-700 dark:text-slate-300">
                        {formatDateIT(v.data)} · {formatCurrency(v.importo)} · {v.da_nome} → {v.a_nome}
                      </span>
                      {eliminaId === v.id ? (
                        <span className="flex items-center gap-2">
                          <span className="text-xs text-slate-600 dark:text-slate-400">Confermi?</span>
                          <button
                            type="button"
                            disabled={busyAction}
                            onClick={() => void handleElimina(v.id)}
                            className="min-h-[36px] px-3 rounded-lg bg-rose-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
                          >
                            Sì, elimina
                          </button>
                          <button
                            type="button"
                            onClick={() => setEliminaId(null)}
                            className="min-h-[36px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-xs cursor-pointer"
                          >
                            No
                          </button>
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={busyAction}
                          onClick={() => setEliminaId(v.id)}
                          className="min-h-[36px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          Elimina
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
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
