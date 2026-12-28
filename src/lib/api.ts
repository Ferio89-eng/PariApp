import type { Fondo, Membro, Movimento, MovimentoInput, SituazioneMese } from '../types/finance';
import { supabase } from './supabase';

export class AppError extends Error {
  readonly isMigrationMissing: boolean;
  readonly code?: string;

  constructor(message: string, options?: { isMigrationMissing?: boolean; code?: string }) {
    super(message);
    this.name = 'AppError';
    this.isMigrationMissing = Boolean(options?.isMigrationMissing);
    this.code = options?.code;
  }
}

function isMissingDbObject(code?: string, message?: string): boolean {
  if (!code && !message) return false;
  if (code === '42883' || code === 'PGRST202' || code === '42P01' || code === 'PGRST205') {
    return true;
  }
  const lower = (message ?? '').toLowerCase();
  return (
    lower.includes('could not find the function') ||
    lower.includes('does not exist')
  );
}

export function translateError(err: unknown, fallback: string): AppError {
  if (err instanceof AppError) return err;
  const e = err as { code?: string; message?: string; status?: number } | null;
  const code = e?.code;
  const msg = e?.message ?? '';

  if (isMissingDbObject(code, msg)) {
    return new AppError(
      'Le viste e le funzioni SQL di calcolo non sono ancora presenti su Supabase. Esegui in ordine i file 000, 001, 002, 003, 004 e 005 nella cartella supabase/migrations dall\'SQL Editor del tuo progetto.',
      { isMigrationMissing: true, code }
    );
  }

  if (msg.toLowerCase().includes('invalid login credentials')) {
    return new AppError('Email o password non corrette. Controlla i dati e riprova.', { code });
  }
  if (msg.toLowerCase().includes('email not confirmed')) {
    return new AppError(
      'Account non confermato su Supabase. Conferma l\'utente dalla sezione Authentication del progetto.',
      { code }
    );
  }
  if (msg.toLowerCase().includes('failed to fetch') || msg.toLowerCase().includes('networkerror')) {
    return new AppError(
      'Impossibile contattare il server. Controlla la connessione internet e riprova.',
      { code }
    );
  }
  if (code === '42501' || msg.toLowerCase().includes('row-level security')) {
    return new AppError(
      'Permesso negato su questo fondo. Verifica di aver effettuato l\'accesso con l\'account abilitato.',
      { code }
    );
  }
  if (code === '23514') {
    return new AppError(
      'Valore non valido: l\'importo deve essere positivo e il mese di competenza deve essere il 1° del mese.',
      { code }
    );
  }
  if (code === '23503') {
    return new AppError(
      'La persona selezionata non risulta membro di questo fondo. Ricarica la pagina e riprova.',
      { code }
    );
  }
  if (code === '22P02') {
    return new AppError('Formato dati non valido. Controlla data e importo inseriti.', { code });
  }
  if (code === 'P0001' && msg.trim()) {
    return new AppError(msg.trim(), { code });
  }

  return new AppError(fallback, { code });
}

export async function signInWithPassword(email: string, password: string) {
  const { data, error } = await supabase.auth.signInWithPassword({
    email: email.trim(),
    password,
  });
  if (error) throw translateError(error, 'Accesso non riuscito. Riprova tra poco.');
  return data;
}

export async function signOut() {
  const { error } = await supabase.auth.signOut();
  if (error) throw translateError(error, 'Impossibile uscire dall\'account. Riprova.');
}

export async function fetchFondi(): Promise<Fondo[]> {
  const { data, error } = await supabase
    .from('fondi')
    .select('id, nome')
    .order('nome', { ascending: true });
  if (error) throw translateError(error, 'Impossibile caricare i fondi disponibili.');
  return (data ?? []) as Fondo[];
}

export async function fetchMembri(fondoId: string): Promise<Membro[]> {
  const { data, error } = await supabase
    .from('membri')
    .select('fondo_id, user_id, nome')
    .eq('fondo_id', fondoId)
    .order('user_id', { ascending: true });
  if (error) throw translateError(error, 'Impossibile caricare i membri del fondo.');
  return (data ?? []) as Membro[];
}

export async function fetchMovimentiMese(fondoId: string, meseIso: string): Promise<Movimento[]> {
  const { data, error } = await supabase
    .from('movimenti')
    .select('id, fondo_id, data, mese, descrizione, causale, tipo, importo, persona, creato_il')
    .eq('fondo_id', fondoId)
    .eq('mese', meseIso)
    .order('data', { ascending: false })
    .order('creato_il', { ascending: false });
  if (error) throw translateError(error, 'Impossibile caricare i movimenti del mese.');
  return ((data ?? []) as Array<Omit<Movimento, 'importo'> & { importo: number | string }>).map(
    (row) => ({
      ...row,
      importo: Number(row.importo),
    })
  );
}

export async function createMovimento(input: MovimentoInput): Promise<Movimento> {
  const { data, error } = await supabase
    .from('movimenti')
    .insert({
      fondo_id: input.fondo_id,
      data: input.data,
      mese: input.mese,
      descrizione: input.descrizione.trim(),
      causale: input.causale?.trim() ? input.causale.trim() : null,
      tipo: input.tipo,
      importo: input.importo,
      persona: input.persona,
    })
    .select('id, fondo_id, data, mese, descrizione, causale, tipo, importo, persona, creato_il')
    .single();
  if (error) throw translateError(error, 'Impossibile salvare il movimento. Controlla i campi e riprova.');
  return { ...(data as Movimento), importo: Number(data.importo) };
}

export async function updateMovimento(id: string, input: Omit<MovimentoInput, 'fondo_id'>): Promise<Movimento> {
  const { data, error } = await supabase
    .from('movimenti')
    .update({
      data: input.data,
      mese: input.mese,
      descrizione: input.descrizione.trim(),
      causale: input.causale?.trim() ? input.causale.trim() : null,
      tipo: input.tipo,
      importo: input.importo,
      persona: input.persona,
    })
    .eq('id', id)
    .select('id, fondo_id, data, mese, descrizione, causale, tipo, importo, persona, creato_il')
    .single();
  if (error) throw translateError(error, 'Impossibile aggiornare il movimento. Riprova.');
  return { ...(data as Movimento), importo: Number(data.importo) };
}

export async function deleteMovimento(id: string): Promise<void> {
  const { error } = await supabase.from('movimenti').delete().eq('id', id);
  if (error) throw translateError(error, 'Impossibile eliminare il movimento. Riprova.');
}

function normalizeSituazione(raw: Record<string, unknown>): SituazioneMese {
  const num = (v: unknown) => Number(v ?? 0);
  const ce = (raw.conto_economico ?? {}) as Record<string, unknown>;
  const sp = (raw.stato_patrimoniale ?? {}) as Record<string, unknown>;
  const dettaglio = Array.isArray(raw.dettaglio_persone)
    ? raw.dettaglio_persone.map((item) => {
        const d = item as Record<string, unknown>;
        return {
          user_id: String(d.user_id ?? ''),
          nome: String(d.nome ?? ''),
          speso: num(d.speso),
          incassato: num(d.incassato),
          contributi: num(d.contributi),
          netto: num(d.netto),
          quota: num(d.quota),
          delta: num(d.delta),
        };
      })
    : [];

  return {
    fondo_id: String(raw.fondo_id ?? ''),
    mese: String(raw.mese ?? ''),
    is_primo_mese: Boolean(raw.is_primo_mese),
    totale_spese: num(raw.totale_spese),
    totale_entrate: num(raw.totale_entrate),
    totale_contributi: num(raw.totale_contributi),
    spesa_netta_da_dividere: num(raw.spesa_netta_da_dividere),
    numero_movimenti: Number(raw.numero_movimenti ?? 0),
    delta_mese_m1: num(raw.delta_mese_m1),
    riporto_m1: num(raw.riporto_m1),
    riporto_importo: num(raw.riporto_importo),
    riporto_debitore_nome: raw.riporto_debitore_nome ? String(raw.riporto_debitore_nome) : null,
    riporto_creditore_nome: raw.riporto_creditore_nome ? String(raw.riporto_creditore_nome) : null,
    delta_mese_importo: num(raw.delta_mese_importo),
    delta_mese_debitore_nome: raw.delta_mese_debitore_nome ? String(raw.delta_mese_debitore_nome) : null,
    delta_mese_creditore_nome: raw.delta_mese_creditore_nome ? String(raw.delta_mese_creditore_nome) : null,
    conguaglio_totale_m1: num(raw.conguaglio_totale_m1),
    conguaglio_totale_importo: num(raw.conguaglio_totale_importo),
    debitore_user_id: raw.debitore_user_id ? String(raw.debitore_user_id) : null,
    debitore_nome: raw.debitore_nome ? String(raw.debitore_nome) : null,
    creditore_user_id: raw.creditore_user_id ? String(raw.creditore_user_id) : null,
    creditore_nome: raw.creditore_nome ? String(raw.creditore_nome) : null,
    riserva_iniziale: num(raw.riserva_iniziale),
    riserva_da_chiusura: Boolean(raw.riserva_da_chiusura),
    riserva_attesa: raw.riserva_attesa === undefined || raw.riserva_attesa === null
      ? null
      : num(raw.riserva_attesa),
    riserva_divergente: Boolean(raw.riserva_divergente),
    fondo_cassa: num(raw.fondo_cassa),
    conto_economico: {
      entrate: num(ce.entrate),
      contributi: num(ce.contributi),
      ricavi: num(ce.ricavi),
      costi: num(ce.costi),
      utile_netto: num(ce.utile_netto),
    },
    stato_patrimoniale: {
      fondo_cassa: num(sp.fondo_cassa),
      crediti: num(sp.crediti),
      credito_etichetta: String(sp.credito_etichetta ?? ''),
      totale_attivita: num(sp.totale_attivita),
      debiti: num(sp.debiti),
      debito_etichetta: String(sp.debito_etichetta ?? ''),
      riserva_iniziale: num(sp.riserva_iniziale),
      utile_netto: num(sp.utile_netto),
      totale_passivita_e_netto: num(sp.totale_passivita_e_netto),
      quadra: Boolean(sp.quadra),
    },
    versato_il: raw.versato_il ? String(raw.versato_il) : null,
    chiusura_esiste: Boolean(raw.chiusura_esiste),
    mese_precedente: raw.mese_precedente ? String(raw.mese_precedente) : null,
    versato_il_precedente: raw.versato_il_precedente ? String(raw.versato_il_precedente) : null,
    dettaglio_persone: dettaglio,
  };
}

export async function apriMese(fondoId: string, meseIso: string): Promise<SituazioneMese> {
  const { data, error } = await supabase.rpc('apri_mese', {
    p_fondo_id: fondoId,
    p_mese: meseIso,
  });
  if (error) throw translateError(error, 'Impossibile aprire il mese selezionato.');
  return normalizeSituazione((data ?? {}) as Record<string, unknown>);
}

export async function confrontaRiservaMese(
  fondoId: string,
  meseIso: string
): Promise<{ riserva_attesa: number; riserva_divergente: boolean }> {
  const { data, error } = await supabase.rpc('confronta_riserva_mese', {
    p_fondo_id: fondoId,
    p_mese: meseIso,
  });
  if (error) throw translateError(error, 'Impossibile confrontare la riserva del mese.');
  const raw = (data ?? {}) as Record<string, unknown>;
  return {
    riserva_attesa: Number(raw.riserva_attesa ?? 0),
    riserva_divergente: Boolean(raw.riserva_divergente),
  };
}

export async function fetchSituazioneMese(fondoId: string, meseIso: string): Promise<SituazioneMese> {
  const aperta = await apriMese(fondoId, meseIso);
  const confronto = await confrontaRiservaMese(fondoId, meseIso);
  return {
    ...aperta,
    riserva_attesa: confronto.riserva_attesa,
    riserva_divergente: confronto.riserva_divergente,
  };
}

export async function segnaVersato(
  fondoId: string,
  meseIso: string,
  dataVersamento: string
): Promise<SituazioneMese> {
  const { data, error } = await supabase.rpc('segna_conguaglio_versato', {
    p_fondo_id: fondoId,
    p_mese: meseIso,
    p_data_versamento: dataVersamento,
  });
  if (error) throw translateError(error, 'Impossibile segnare il conguaglio come versato.');
  return normalizeSituazione((data ?? {}) as Record<string, unknown>);
}

export async function annullaVersato(fondoId: string, meseIso: string): Promise<SituazioneMese> {
  const { data, error } = await supabase.rpc('annulla_conguaglio_versato', {
    p_fondo_id: fondoId,
    p_mese: meseIso,
  });
  if (error) throw translateError(error, 'Impossibile annullare il versamento del conguaglio.');
  return normalizeSituazione((data ?? {}) as Record<string, unknown>);
}

export async function impostaRiservaIniziale(
  fondoId: string,
  meseIso: string,
  riserva: number
): Promise<SituazioneMese> {
  const { data, error } = await supabase.rpc('imposta_riserva_iniziale', {
    p_fondo_id: fondoId,
    p_mese: meseIso,
    p_riserva: riserva,
  });
  if (error) throw translateError(error, 'Impossibile salvare la riserva iniziale.');
  return normalizeSituazione((data ?? {}) as Record<string, unknown>);
}
