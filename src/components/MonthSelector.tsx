import { ChevronLeft, ChevronRight } from 'lucide-react';
import {
  currentMonthIso,
  formatMonthLabel,
  shiftMonth,
  toFirstOfMonth,
  toMonthInputValue,
} from '../lib/format';

interface MonthSelectorProps {
  selectedMonth: string; // YYYY-MM-01
  onChange: (nextMonth: string) => void;
}

export function MonthSelector({ selectedMonth, onChange }: MonthSelectorProps) {
  const isCurrent = selectedMonth === currentMonthIso();

  return (
    <div className="flex items-center gap-2">
      <div className="flex items-center bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-0.5">
        <button
          type="button"
          onClick={() => onChange(shiftMonth(selectedMonth, -1))}
          aria-label="Mese precedente"
          className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-300 dark:hover:text-white dark:hover:bg-slate-800 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 dark:focus-visible:ring-teal-400 cursor-pointer"
        >
          <ChevronLeft className="w-5 h-5" aria-hidden="true" />
        </button>

        <div className="relative flex items-center px-2">
          <label htmlFor="month-picker-input" className="sr-only">
            Seleziona mese
          </label>
          <span
            aria-hidden="true"
            className="text-sm sm:text-base font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap min-w-[132px] sm:min-w-[152px] text-center select-none pointer-events-none"
          >
            {formatMonthLabel(selectedMonth)}
          </span>
          <input
            id="month-picker-input"
            type="month"
            value={toMonthInputValue(selectedMonth)}
            onChange={(e) => {
              if (e.target.value) onChange(toFirstOfMonth(e.target.value));
            }}
            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
          />
        </div>

        <button
          type="button"
          onClick={() => onChange(shiftMonth(selectedMonth, 1))}
          aria-label="Mese successivo"
          className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-300 dark:hover:text-white dark:hover:bg-slate-800 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 dark:focus-visible:ring-teal-400 cursor-pointer"
        >
          <ChevronRight className="w-5 h-5" aria-hidden="true" />
        </button>
      </div>

      {!isCurrent && (
        <button
          type="button"
          onClick={() => onChange(currentMonthIso())}
          className="min-h-[40px] px-3 text-xs font-medium text-teal-700 hover:text-teal-800 dark:text-teal-400 dark:hover:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/40 rounded-lg transition-colors whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 dark:focus-visible:ring-teal-400 cursor-pointer"
        >
          Oggi
        </button>
      )}
    </div>
  );
}
