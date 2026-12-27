import { useMemo, useState } from 'react';
import { Download, Pencil, Plus, Trash2 } from 'lucide-react';
import type { Membro, Movimento, TipoMovimento } from '../types/finance';
import { formatCurrency, formatDateIT, formatMonthLabel, TIPO_LABELS } from '../lib/format';
import { exportMovimentiCsv } from '../lib/csv';

type FilterTipo = 'tutti' | TipoMovimento;

interface MovimentiViewProps {
  movimenti: Movimento[];
  membri: Membro[];
  fondoNome: string;
  selectedMonth: string;
  onAdd: () => void;
  onEdit: (movimento: Movimento) => void;
  onDelete: (movimento: Movimento) => Promise<void>;
  busyDeleteId: string | null;
}

const FILTER_OPTIONS: Array<{ value: FilterTipo; label: string }> = [
  { value: 'tutti', label: 'Tutti' },
  { value: 'spesa', label: 'Spese' },
  { value: 'entrata', label: 'Entrate' },
  { value: 'contributo', label: 'Contributi' },
];

export function MovimentiView({
  movimenti,
  membri,
  fondoNome,
  selectedMonth,
  onAdd,
  onEdit,
  onDelete,
  busyDeleteId,
}: MovimentiViewProps) {
  const [filter, setFilter] = useState<FilterTipo>('tutti');
  const [pendingDelete, setPendingDelete] = useState<Movimento | null>(null);

  const membriMap = useMemo(() => {
    const map = new Map<string, Membro>();
    membri.forEach((m) => map.set(m.user_id, m));
    return map;
  }, [membri]);

  const filtered = useMemo(() => {
    if (filter === 'tutti') return movimenti;
    return movimenti.filter((m) => m.tipo === filter);
  }, [movimenti, filter]);

  const totals = useMemo(() => {
    return movimenti.reduce(
      (acc, m) => {
        if (m.tipo === 'spesa') acc.spese += m.importo;
        if (m.tipo === 'entrata') acc.entrate += m.importo;
        if (m.tipo === 'contributo') acc.contributi += m.importo;
        return acc;
      },
      { spese: 0, entrate: 0, contributi: 0 }
    );
  }, [movimenti]);

  function tipoColorClass(tipo: TipoMovimento): string {
    if (tipo === 'spesa') return 'text-rose-700 dark:text-rose-400';
    if (tipo === 'entrata') return 'text-emerald-700 dark:text-emerald-400';
    return 'text-blue-700 dark:text-blue-400';
  }

  function formatMovimentoAmount(m: Movimento): string {
    const prefix = m.tipo === 'spesa' ? '−' : '+';
    return `${prefix}${formatCurrency(m.importo)}`;
  }

  async function handleConfirmDelete() {
    if (!pendingDelete) return;
    const target = pendingDelete;
    await onDelete(target);
    setPendingDelete(null);
  }

  return (
    <div className="space-y-5">
      {/* Barra filtri ed esportazione */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Filtra movimenti per tipo"
          className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800/80 overflow-x-auto max-w-full"
        >
          {FILTER_OPTIONS.map((opt) => {
            const active = filter === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setFilter(opt.value)}
                className={`min-h-[38px] px-3.5 rounded-lg text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 dark:focus-visible:ring-teal-400 ${
                  active
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={movimenti.length === 0}
            onClick={() => exportMovimentiCsv(movimenti, membriMap, fondoNome, selectedMonth)}
            className="min-h-[42px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-2 whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 dark:focus-visible:ring-teal-400"
          >
            <Download className="w-4 h-4" aria-hidden="true" />
            <span>Esporta CSV</span>
          </button>
        </div>
      </div>

      {/* Riga sintetica non incorniciata */}
      {movimenti.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
          <span>
            {filtered.length} {filtered.length === 1 ? 'voce' : 'voci'} in{' '}
            {formatMonthLabel(selectedMonth)}
          </span>
          <span aria-hidden="true">·</span>
          <span className="text-rose-700 dark:text-rose-400">
            Spese {formatCurrency(totals.spese)}
          </span>
          <span aria-hidden="true">·</span>
          <span className="text-emerald-700 dark:text-emerald-400">
            Entrate {formatCurrency(totals.entrate)}
          </span>
          {totals.contributi > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-blue-700 dark:text-blue-400">
                Contributi {formatCurrency(totals.contributi)}
              </span>
            </>
          )}
        </div>
      )}

      {/* Elenco movimenti o stato vuoto */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-6 py-12 text-center space-y-4">
          <div className="space-y-1">
            <p className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {movimenti.length === 0
                ? `Nessun movimento in ${formatMonthLabel(selectedMonth)}`
                : 'Nessuna voce corrisponde al filtro scelto'}
            </p>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {movimenti.length === 0
                ? 'Aggiungi una spesa, un\'entrata o un contributo di appianamento.'
                : 'Cambia filtro per visualizzare gli altri movimenti del mese.'}
            </p>
          </div>
          {movimenti.length === 0 && (
            <button
              type="button"
              onClick={onAdd}
              className="min-h-[44px] px-5 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-400 dark:hover:bg-teal-300 text-white dark:text-teal-950 font-semibold text-sm inline-flex items-center gap-2 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Nuovo movimento</span>
            </button>
          )}
        </div>
      ) : (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          {/* Vista desktop tabellare */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th scope="col" className="py-3.5 px-5">Data</th>
                  <th scope="col" className="py-3.5 px-4">Descrizione</th>
                  <th scope="col" className="py-3.5 px-4">Tipo</th>
                  <th scope="col" className="py-3.5 px-4">Persona</th>
                  <th scope="col" className="py-3.5 px-4 text-right">Importo</th>
                  <th scope="col" className="py-3.5 px-5 text-right">
                    <span className="sr-only">Azioni</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
                {filtered.map((m) => {
                  const personaNome = membriMap.get(m.persona)?.nome ?? '—';
                  const diffCompetenza = m.data.slice(0, 7) !== m.mese.slice(0, 7);

                  return (
                    <tr key={m.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                      <td className="py-3.5 px-5 font-mono text-xs text-slate-600 dark:text-slate-300 tabular-nums whitespace-nowrap">
                        {formatDateIT(m.data)}
                        {diffCompetenza && (
                          <span className="block text-[11px] text-slate-400 dark:text-slate-500 font-sans">
                            comp. {m.mese.slice(5, 7)}/{m.mese.slice(0, 4)}
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 min-w-[200px]">
                        <p className="font-medium text-slate-900 dark:text-slate-100">
                          {m.descrizione}
                        </p>
                        {m.causale && (
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                            {m.causale}
                          </p>
                        )}
                      </td>
                      <td className={`py-3.5 px-4 text-xs font-medium whitespace-nowrap ${tipoColorClass(m.tipo)}`}>
                        {TIPO_LABELS[m.tipo]}
                      </td>
                      <td className="py-3.5 px-4 text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {personaNome}
                      </td>
                      <td className={`py-3.5 px-4 text-right font-mono font-semibold tabular-nums whitespace-nowrap ${tipoColorClass(m.tipo)}`}>
                        {formatMovimentoAmount(m)}
                      </td>
                      <td className="py-3.5 px-5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => onEdit(m)}
                              aria-label={`Modifica ${m.descrizione}`}
                              className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-white dark:hover:bg-slate-800 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
                            >
                              <Pencil className="w-4 h-4" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setPendingDelete(m)}
                              disabled={busyDeleteId === m.id}
                              aria-label={`Elimina ${m.descrizione}`}
                              className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:text-rose-700 hover:bg-rose-50 dark:text-slate-400 dark:hover:text-rose-400 dark:hover:bg-rose-950/40 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 disabled:opacity-50"
                            >
                              <Trash2 className="w-4 h-4" aria-hidden="true" />
                            </button>
                          </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Vista mobile compatta a righe tattili */}
          <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
            {filtered.map((m) => {
              const personaNome = membriMap.get(m.persona)?.nome ?? '—';
              return (
                <div key={m.id} className="p-4 flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="font-medium text-sm text-slate-900 dark:text-slate-100 leading-snug">
                      {m.descrizione}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                      <span className="font-mono tabular-nums">{formatDateIT(m.data)}</span>
                      <span aria-hidden="true"> · </span>
                      <span className={`font-medium ${tipoColorClass(m.tipo)}`}>
                        {TIPO_LABELS[m.tipo]}
                      </span>
                      <span aria-hidden="true"> · </span>
                      <span>{personaNome}</span>
                      {m.causale && (
                        <>
                          <span aria-hidden="true"> · </span>
                          <span>{m.causale}</span>
                        </>
                      )}
                    </p>
                  </div>

                  <div className="flex flex-col items-end gap-1.5 shrink-0">
                    <p className={`font-mono text-sm font-semibold tabular-nums ${tipoColorClass(m.tipo)}`}>
                      {formatMovimentoAmount(m)}
                    </p>
                      <div className="flex items-center gap-0.5 -mr-2">
                        <button
                          type="button"
                          onClick={() => onEdit(m)}
                          aria-label={`Modifica ${m.descrizione}`}
                          className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-white dark:hover:bg-slate-800 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
                        >
                          <Pencil className="w-4 h-4" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setPendingDelete(m)}
                          disabled={busyDeleteId === m.id}
                          aria-label={`Elimina ${m.descrizione}`}
                          className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:text-rose-700 hover:bg-rose-50 dark:text-slate-400 dark:hover:text-rose-400 dark:hover:bg-rose-950/40 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 disabled:opacity-50"
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Dialog conferma eliminazione */}
      {pendingDelete && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-dialog-title"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/50 backdrop-blur-[2px] p-0 sm:p-4"
        >
          <div className="w-full sm:max-w-md bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 p-6 pb-safe animate-dialog-in space-y-5">
            <div className="space-y-1.5">
              <h3
                id="delete-dialog-title"
                className="text-lg font-semibold text-slate-900 dark:text-slate-100"
              >
                Eliminare questo movimento?
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Stai eliminando{' '}
                <span className="font-medium text-slate-900 dark:text-slate-100">
                  {pendingDelete.descrizione}
                </span>{' '}
                di{' '}
                <span className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                  {formatCurrency(pendingDelete.importo)}
                </span>{' '}
                del {formatDateIT(pendingDelete.data)}. L&apos;azione non può essere annullata.
              </p>
            </div>

            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5">
              <button
                type="button"
                disabled={busyDeleteId === pendingDelete.id}
                onClick={() => setPendingDelete(null)}
                className="min-h-[44px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
              >
                Annulla
              </button>
              <button
                type="button"
                disabled={busyDeleteId === pendingDelete.id}
                onClick={handleConfirmDelete}
                className="min-h-[44px] px-4 rounded-xl bg-rose-700 hover:bg-rose-800 text-white text-sm font-semibold cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 disabled:opacity-60"
              >
                {busyDeleteId === pendingDelete.id ? 'Eliminazione…' : 'Elimina definitivamente'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
