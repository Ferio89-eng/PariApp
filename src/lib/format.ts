import type { TipoMovimento } from '../types/finance';

const eurFormatter = new Intl.NumberFormat('it-IT', {
  style: 'currency',
  currency: 'EUR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const monthTitleFormatter = new Intl.DateTimeFormat('it-IT', {
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});

const monthShortFormatter = new Intl.DateTimeFormat('it-IT', {
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});

export function formatCurrency(value: number | string | null | undefined): string {
  const num = Number(value ?? 0);
  if (!Number.isFinite(num)) return eurFormatter.format(0);
  // Evita "-0,00 €"
  const clean = Math.abs(num) < 0.005 ? 0 : num;
  return eurFormatter.format(clean);
}

export function formatSignedCurrency(value: number | string | null | undefined): string {
  const num = Number(value ?? 0);
  if (!Number.isFinite(num) || Math.abs(num) < 0.005) {
    return eurFormatter.format(0);
  }
  return num > 0 ? `+${eurFormatter.format(num)}` : eurFormatter.format(num);
}

/** Formatta YYYY-MM-DD in gg/mm/aaaa senza problemi di fuso orario. */
export function formatDateIT(isoDate: string | null | undefined): string {
  if (!isoDate) return '—';
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate);
  if (!match) return isoDate;
  const [, year, month, day] = match;
  return `${day}/${month}/${year}`;
}

/** Restituisce "Novembre 2026" da "2026-11-01". */
export function formatMonthLabel(monthIso: string): string {
  const [y, m] = monthIso.split('-').map(Number);
  if (!y || !m) return monthIso;
  const d = new Date(Date.UTC(y, m - 1, 1));
  const raw = monthTitleFormatter.format(d);
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}

export function formatMonthShort(monthIso: string): string {
  const [y, m] = monthIso.split('-').map(Number);
  if (!y || !m) return monthIso;
  const d = new Date(Date.UTC(y, m - 1, 1));
  const raw = monthShortFormatter.format(d);
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}

/** Normalizza qualsiasi data YYYY-MM-DD o YYYY-MM al 1° del mese (YYYY-MM-01). */
export function toFirstOfMonth(dateIso: string): string {
  const match = /^(\d{4})-(\d{2})/.exec(dateIso);
  if (!match) {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    return `${y}-${m}-01`;
  }
  return `${match[1]}-${match[2]}-01`;
}

/** YYYY-MM per input[type="month"]. */
export function toMonthInputValue(monthIso: string): string {
  return monthIso.slice(0, 7);
}

/** Restituisce la data locale odierna in formato YYYY-MM-DD. */
export function todayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function currentMonthIso(): string {
  return toFirstOfMonth(todayIso());
}

/** Aggiunge delta mesi a YYYY-MM-01. */
export function shiftMonth(monthIso: string, deltaMonths: number): string {
  const [y, m] = monthIso.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + deltaMonths, 1));
  const ny = d.getUTCFullYear();
  const nm = String(d.getUTCMonth() + 1).padStart(2, '0');
  return `${ny}-${nm}-01`;
}

/**
 * Converte una stringa numerica italiana o internazionale in importo positivo
 * con al massimo 2 decimali. Rifiuta numeri negativi, zero e testo non numerico.
 */
export function parsePositiveAmount(raw: string): { value: number | null; error: string | null } {
  const trimmed = raw.trim().replace(/\s+/g, '');
  if (!trimmed) {
    return { value: null, error: 'Inserisci un importo.' };
  }
  if (trimmed.startsWith('-')) {
    return { value: null, error: 'Inserisci un importo positivo (il segno è definito dal tipo).' };
  }

  // Consenti solo cifre, virgola e punto (es. 123,45 o 123.45 o 1.234,56)
  if (!/^[0-9.,]+$/.test(trimmed)) {
    return { value: null, error: 'Inserisci solo numeri validi (es. 24,50).' };
  }

  let normalized = trimmed;
  const lastComma = trimmed.lastIndexOf(',');
  const lastDot = trimmed.lastIndexOf('.');

  if (lastComma !== -1 && lastDot !== -1) {
    if (lastComma > lastDot) {
      // Formato italiano: 1.234,56
      normalized = trimmed.replace(/\./g, '').replace(',', '.');
    } else {
      // Formato inglese: 1,234.56
      normalized = trimmed.replace(/,/g, '');
    }
  } else if (lastComma !== -1) {
    const parts = trimmed.split(',');
    if (parts.length > 2 || parts[1].length > 2) {
      return { value: null, error: 'Usa al massimo due cifre decimali (es. 24,50).' };
    }
    normalized = trimmed.replace(',', '.');
  } else if (lastDot !== -1) {
    const parts = trimmed.split('.');
    if (parts.length > 2) {
      return { value: null, error: 'Formato importo non valido (es. 24,50).' };
    }
    if (parts[1].length > 2) {
      return { value: null, error: 'Usa al massimo due cifre decimali (es. 24,50).' };
    }
  }

  const parsed = Number(normalized);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return { value: null, error: 'L\'importo deve essere maggiore di zero.' };
  }
  if (parsed > 9999999.99) {
    return { value: null, error: 'Importo troppo elevato.' };
  }

  return { value: Math.round(parsed * 100) / 100, error: null };
}

/** Converte una riserva iniziale (che può essere 0, positiva o negativa) in numero valido. */
export function parseSignedAmount(raw: string): { value: number | null; error: string | null } {
  const trimmed = raw.trim().replace(/\s+/g, '');
  if (!trimmed) {
    return { value: null, error: 'Inserisci un valore (es. 0,00).' };
  }
  const isNeg = trimmed.startsWith('-');
  const unsigned = isNeg ? trimmed.slice(1) : trimmed;
  if (!/^[0-9.,]+$/.test(unsigned)) {
    return { value: null, error: 'Inserisci solo numeri validi (es. 150,00).' };
  }
  let normalized = unsigned;
  const lastComma = unsigned.lastIndexOf(',');
  const lastDot = unsigned.lastIndexOf('.');
  if (lastComma !== -1 && lastDot !== -1) {
    normalized =
      lastComma > lastDot
        ? unsigned.replace(/\./g, '').replace(',', '.')
        : unsigned.replace(/,/g, '');
  } else if (lastComma !== -1) {
    normalized = unsigned.replace(',', '.');
  }
  const parsed = Number(normalized);
  if (!Number.isFinite(parsed)) {
    return { value: null, error: 'Inserisci un numero valido.' };
  }
  const signed = Math.round((isNeg ? -parsed : parsed) * 100) / 100;
  return { value: signed, error: null };
}

export const TIPO_LABELS: Record<TipoMovimento, string> = {
  spesa: 'Spesa',
  entrata: 'Entrata',
  contributo: 'Contributo',
};

export const TIPO_HELPERS: Record<TipoMovimento, string> = {
  spesa: 'Riduce il fondo cassa e si divide tra i due membri.',
  entrata: 'Es. assegno o regalo: aumenta il fondo e riduce la spesa da dividere.',
  contributo: 'Appianamento: entra solo nel fondo cassa e non cambia la quota.',
};

export function formatAmountInput(value: number): string {
  return value.toFixed(2).replace('.', ',');
}
