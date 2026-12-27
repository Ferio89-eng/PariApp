import { useEffect, useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import type { Membro, Movimento, MovimentoInput, TipoMovimento } from '../types/finance';
import {
  formatAmountInput,
  formatMonthLabel,
  parsePositiveAmount,
  TIPO_HELPERS,
  TIPO_LABELS,
  todayIso,
  toFirstOfMonth,
  toMonthInputValue,
} from '../lib/format';

interface MovimentoSheetProps {
  open: boolean;
  onClose: () => void;
  fondoId: string;
  selectedMonth: string; // YYYY-MM-01
  membri: Membro[];
  currentUserId: string;
  editingMovimento: Movimento | null;
  onSubmit: (payload: MovimentoInput, editingId: string | null) => Promise<void>;
  saving: boolean;
}

const TIPI: TipoMovimento[] = ['spesa', 'entrata', 'contributo'];

function defaultDateForMonth(monthIso: string): string {
  const today = todayIso();
  if (today.slice(0, 7) === monthIso.slice(0, 7)) {
    return today;
  }
  return monthIso;
}

export function MovimentoSheet({
  open,
  onClose,
  fondoId,
  selectedMonth,
  membri,
  currentUserId,
  editingMovimento,
  onSubmit,
  saving,
}: MovimentoSheetProps) {
  const [tipo, setTipo] = useState<TipoMovimento>('spesa');
  const [importoRaw, setImportoRaw] = useState('');
  const [descrizione, setDescrizione] = useState('');
  const [causale, setCausale] = useState('');
  const [data, setData] = useState(todayIso());
  const [mese, setMese] = useState(selectedMonth);
  const [persona, setPersona] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (editingMovimento) {
      setTipo(editingMovimento.tipo);
      setImportoRaw(formatAmountInput(editingMovimento.importo));
      setDescrizione(editingMovimento.descrizione);
      setCausale(editingMovimento.causale ?? '');
      setData(editingMovimento.data);
      setMese(toFirstOfMonth(editingMovimento.mese));
      setPersona(editingMovimento.persona);
    } else {
      setTipo('spesa');
      setImportoRaw('');
      setDescrizione('');
      setCausale('');
      setData(defaultDateForMonth(selectedMonth));
      setMese(selectedMonth);
      const self = membri.find((m) => m.user_id === currentUserId);
      setPersona(self?.user_id ?? membri[0]?.user_id ?? '');
    }
  }, [open, editingMovimento, selectedMonth, membri, currentUserId]);

  useEffect(() => {
    if (!open) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape' && !saving) onClose();
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, saving, onClose]);

  if (!open) return null;

  const competenzaDiversa = data.slice(0, 7) !== mese.slice(0, 7);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    const parsedAmount = parsePositiveAmount(importoRaw);
    if (parsedAmount.error || parsedAmount.value === null) {
      setError(parsedAmount.error ?? 'Inserisci un importo positivo valido.');
      return;
    }

    if (!descrizione.trim()) {
      setError('Inserisci una descrizione (es. Pediatra, Pannolini, Assegno).');
      return;
    }

    if (!data) {
      setError('Seleziona la data del movimento.');
      return;
    }

    if (!mese) {
      setError('Seleziona il mese di competenza.');
      return;
    }

    if (!persona) {
      setError('Seleziona chi ha pagato o incassato.');
      return;
    }

    try {
      await onSubmit(
        {
          fondo_id: fondoId,
          tipo,
          importo: parsedAmount.value,
          descrizione: descrizione.trim(),
          causale: causale.trim() ? causale.trim() : null,
          data,
          mese: toFirstOfMonth(mese),
          persona,
        },
        editingMovimento?.id ?? null
      );
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Errore nel salvataggio del movimento.';
      setError(msg);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="movimento-sheet-title"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/50 backdrop-blur-[2px]"
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving) onClose();
      }}
    >
      <div className="w-full sm:max-w-lg max-h-[92dvh] flex flex-col bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 animate-sheet-up sm:animate-dialog-in overflow-hidden">
        {/* Maniglia mobile */}
        <div className="sm:hidden pt-3 pb-1 flex justify-center shrink-0">
          <div className="w-10 h-1.5 rounded-full bg-slate-300 dark:bg-slate-700" aria-hidden="true" />
        </div>

        {/* Header */}
        <header className="flex items-center justify-between gap-4 px-5 sm:px-6 py-3.5 border-b border-slate-200 dark:border-slate-800 shrink-0">
          <h2
            id="movimento-sheet-title"
            className="text-lg font-semibold text-slate-900 dark:text-slate-100"
          >
            {editingMovimento ? 'Modifica movimento' : 'Nuovo movimento'}
          </h2>
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            aria-label="Chiudi finestra"
            className="min-h-[40px] min-w-[40px] -mr-2 inline-flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-white dark:hover:bg-slate-800 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </header>

        {/* Form scorrevole */}
        <form id="movimento-form" onSubmit={handleSubmit} noValidate className="flex-1 overflow-y-auto px-5 sm:px-6 py-5 space-y-5">
          {error && (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 dark:border-rose-900/60 dark:bg-rose-950/40 px-4 py-3 text-sm text-rose-800 dark:text-rose-200"
            >
              {error}
            </div>
          )}

          {/* Tipo */}
          <div className="space-y-2">
            <span className="block text-sm font-medium text-slate-700 dark:text-slate-200">
              Tipo di movimento
            </span>
            <div
              role="radiogroup"
              aria-label="Tipo di movimento"
              className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800"
            >
              {TIPI.map((t) => {
                const active = tipo === t;
                return (
                  <button
                    key={t}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setTipo(t)}
                    className={`min-h-[42px] rounded-lg text-sm font-semibold transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 dark:focus-visible:ring-teal-400 ${
                      active
                        ? t === 'spesa'
                          ? 'bg-white dark:bg-slate-900 text-rose-700 dark:text-rose-400 shadow-xs'
                          : t === 'entrata'
                          ? 'bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-400 shadow-xs'
                          : 'bg-white dark:bg-slate-900 text-blue-700 dark:text-blue-400 shadow-xs'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {TIPO_LABELS[t]}
                  </button>
                );
              })}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {TIPO_HELPERS[tipo]}
            </p>
          </div>

          {/* Importo */}
          <div className="space-y-1.5">
            <label
              htmlFor="mov-importo"
              className="block text-sm font-medium text-slate-700 dark:text-slate-200"
            >
              Importo (€)
            </label>
            <input
              id="mov-importo"
              type="text"
              inputMode="decimal"
              required
              value={importoRaw}
              onChange={(e) => {
                // Impedisce di digitare il segno meno o lettere non numeriche
                const cleaned = e.target.value.replace(/[^0-9.,]/g, '');
                setImportoRaw(cleaned);
              }}
              placeholder="0,00"
              className="w-full min-h-[48px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-4 py-2.5 font-mono text-xl font-semibold text-slate-900 dark:text-slate-100 tabular-nums placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 dark:focus-visible:ring-teal-400 focus-visible:border-transparent"
            />
          </div>

          {/* Descrizione */}
          <div className="space-y-1.5">
            <label
              htmlFor="mov-descrizione"
              className="block text-sm font-medium text-slate-700 dark:text-slate-200"
            >
              Descrizione
            </label>
            <input
              id="mov-descrizione"
              type="text"
              required
              maxLength={140}
              value={descrizione}
              onChange={(e) => setDescrizione(e.target.value)}
              placeholder={
                tipo === 'spesa'
                  ? 'Es. Pannolini, pediatra, mensa…'
                  : tipo === 'entrata'
                  ? 'Es. Assegno INPS, regalo…'
                  : 'Es. Versamento di appianamento'
              }
              className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-base text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 dark:focus-visible:ring-teal-400 focus-visible:border-transparent"
            />
          </div>

          {/* Causale */}
          <div className="space-y-1.5">
            <label
              htmlFor="mov-causale"
              className="block text-sm font-medium text-slate-700 dark:text-slate-200"
            >
              Causale <span className="text-slate-400 font-normal">(facoltativa)</span>
            </label>
            <input
              id="mov-causale"
              type="text"
              maxLength={120}
              value={causale}
              onChange={(e) => setCausale(e.target.value)}
              placeholder="Es. Farmacia, asilo, vestiti…"
              className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-base text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 dark:focus-visible:ring-teal-400 focus-visible:border-transparent"
            />
          </div>

          {/* Data e Mese di competenza */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label
                htmlFor="mov-data"
                className="block text-sm font-medium text-slate-700 dark:text-slate-200"
              >
                Data movimento
              </label>
              <input
                id="mov-data"
                type="date"
                required
                value={data}
                onChange={(e) => setData(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 dark:focus-visible:ring-teal-400 focus-visible:border-transparent"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="mov-mese"
                className="block text-sm font-medium text-slate-700 dark:text-slate-200"
              >
                Mese di competenza
              </label>
              <input
                id="mov-mese"
                type="month"
                required
                value={toMonthInputValue(mese)}
                onChange={(e) => {
                  if (e.target.value) setMese(toFirstOfMonth(e.target.value));
                }}
                className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 dark:focus-visible:ring-teal-400 focus-visible:border-transparent"
              />
            </div>
          </div>

          {competenzaDiversa && (
            <p className="text-xs text-amber-800 dark:text-amber-300">
              Questa voce verrà conteggiata nel conguaglio di{' '}
              <span className="font-semibold">{formatMonthLabel(mese)}</span>, anche se la data è
              in un altro mese.
            </p>
          )}

          {/* Persona */}
          <div className="space-y-1.5">
            <label
              htmlFor="mov-persona"
              className="block text-sm font-medium text-slate-700 dark:text-slate-200"
            >
              {tipo === 'spesa' ? 'Chi ha pagato' : 'Chi ha incassato'}
            </label>
            <select
              id="mov-persona"
              required
              value={persona}
              onChange={(e) => setPersona(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-base text-slate-900 dark:text-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 dark:focus-visible:ring-teal-400 focus-visible:border-transparent"
            >
              {membri.map((m) => (
                <option key={m.user_id} value={m.user_id}>
                  {m.nome}
                </option>
              ))}
            </select>
          </div>
        </form>

        {/* Footer fisso comodo col pollice */}
        <footer className="px-5 sm:px-6 pt-3.5 pb-safe border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center gap-3 shrink-0">
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            className="min-h-[48px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
          >
            Annulla
          </button>
          <button
            type="submit"
            form="movimento-form"
            disabled={saving}
            className="flex-1 min-h-[48px] rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-400 dark:hover:bg-teal-300 text-white dark:text-teal-950 font-semibold text-sm transition-colors cursor-pointer disabled:opacity-60 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 dark:focus-visible:ring-teal-400"
          >
            {saving
              ? 'Salvataggio…'
              : editingMovimento
              ? 'Salva modifiche'
              : 'Salva movimento'}
          </button>
        </footer>
      </div>
    </div>
  );
}
