export type TipoMovimento = 'spesa' | 'entrata' | 'contributo';

export interface Fondo {
  id: string;
  nome: string;
}

export interface Membro {
  fondo_id: string;
  user_id: string;
  nome: string;
}

export interface Movimento {
  id: string;
  fondo_id: string;
  data: string; // YYYY-MM-DD
  mese: string; // YYYY-MM-01
  descrizione: string;
  causale: string | null;
  tipo: TipoMovimento;
  importo: number;
  persona: string;
  creato_il: string;
}

export interface MovimentoInput {
  fondo_id: string;
  data: string;
  mese: string;
  descrizione: string;
  causale: string | null;
  tipo: TipoMovimento;
  importo: number;
  persona: string;
}

export interface DettaglioPersona {
  user_id: string;
  nome: string;
  speso: number;
  incassato: number;
  contributi: number;
  netto: number;
  quota: number;
  delta: number;
}

export interface ContoEconomico {
  entrate: number;
  contributi: number;
  ricavi: number;
  costi: number;
  utile_netto: number;
}

export interface StatoPatrimoniale {
  fondo_cassa: number;
  crediti: number;
  credito_etichetta: string;
  totale_attivita: number;
  debiti: number;
  debito_etichetta: string;
  riserva_iniziale: number;
  utile_netto: number;
  totale_passivita_e_netto: number;
  quadra: boolean;
}

export interface Versamento {
  id: string;
  data: string;
  mese: string;
  importo: number;
  da: string;
  a: string;
  da_nome: string;
  a_nome: string;
}

export interface PropostaVersamento {
  da: string | null;
  a: string | null;
  da_nome: string | null;
  a_nome: string | null;
  mese: string | null;
  importo: number;
  residuo: number;
}

export interface VersamentoInput {
  fondo_id: string;
  data: string;
  mese: string;
  importo: number;
  da: string;
  a: string;
}

export interface SituazioneMese {
  fondo_id: string;
  mese: string;
  is_primo_mese: boolean;
  conguaglio_dal: string | null;
  conguaglio_attivo: boolean;
  mese_prima_avvio: boolean;
  totale_spese: number;
  totale_entrate: number;
  totale_contributi: number;
  spesa_netta_da_dividere: number;
  numero_movimenti: number;
  delta_mese_m1: number;
  riporto_m1: number;
  riporto_importo: number;
  riporto_debitore_nome: string | null;
  riporto_creditore_nome: string | null;
  delta_mese_importo: number;
  delta_mese_debitore_nome: string | null;
  delta_mese_creditore_nome: string | null;
  conguaglio_totale_m1: number;
  conguaglio_totale_importo: number;
  residuo_m1: number;
  residuo_importo: number;
  residuo_fine_mese: number;
  versato_finora: number;
  dovuto_mese: number;
  resta: number;
  in_pari: boolean;
  debitore_user_id: string | null;
  debitore_nome: string | null;
  creditore_user_id: string | null;
  creditore_nome: string | null;
  riserva_iniziale: number;
  riserva_da_chiusura: boolean;
  riserva_attesa: number | null;
  riserva_divergente: boolean;
  fondo_cassa: number;
  conto_economico: ContoEconomico;
  stato_patrimoniale: StatoPatrimoniale;
  chiusura_esiste: boolean;
  mese_precedente: string | null;
  versamenti: Versamento[];
  proposta: PropostaVersamento;
  dettaglio_persone: DettaglioPersona[];
}

export type ActiveTab = 'riepilogo' | 'movimenti' | 'bilancio' | 'guida';
