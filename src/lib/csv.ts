import type { Membro, Movimento } from '../types/finance';
import { formatDateIT, TIPO_LABELS } from './format';

/** Neutralizza potenziali formule quando il CSV viene aperto in Excel o LibreOffice. */
function csvCell(value: string | number | null | undefined): string {
  const str = String(value ?? '');
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

function formatNumberIT(value: number): string {
  return value.toFixed(2).replace('.', ',');
}

export function exportMovimentiCsv(
  movimenti: Movimento[],
  membriMap: Map<string, Membro>,
  fondoNome: string,
  meseIso: string
): void {
  const header = [
    'Data',
    'Mese di competenza',
    'Descrizione',
    'Causale',
    'Tipo',
    'Importo (EUR)',
    'Persona',
  ];

  const rows = movimenti.map((m) => [
    formatDateIT(m.data),
    formatDateIT(m.mese),
    m.descrizione,
    m.causale ?? '',
    TIPO_LABELS[m.tipo],
    formatNumberIT(Number(m.importo)),
    membriMap.get(m.persona)?.nome ?? '—',
  ]);

  const lines = [
    header.map(csvCell).join(';'),
    ...rows.map((r) => r.map(csvCell).join(';')),
  ];

  // BOM UTF-8 + separatore ";" per apertura diretta in Excel in italiano
  const blob = new Blob([`\uFEFF${lines.join('\r\n')}`], {
    type: 'text/csv;charset=utf-8;',
  });

  const safeFondo = fondoNome
    .toLowerCase()
    .replace(/[^a-z0-9]+/gi, '-')
    .replace(/^-|-$/g, '') || 'fondo';
  const monthPart = meseIso.slice(0, 7);

  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `movimenti-${safeFondo}-${monthPart}.csv`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
