-- Migrazione 002: Funzioni RPC per situazione mensile (inclusi mesi vuoti),
-- chiusura con creazione automatica del mese successivo, annullamento e riserva iniziale.
-- Tutte le funzioni usano SECURITY INVOKER e verificano esplicitamente is_member(p_fondo_id).

create or replace function public.get_situazione_mese(
  p_fondo_id uuid,
  p_mese date
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_mese date := date_trunc('month', p_mese)::date;
  v_row public.v_bilancio_mensile%rowtype;
  v_prev public.v_bilancio_mensile%rowtype;
  v_dettaglio jsonb;
  v_ha_riga_mese boolean := false;
  v_m1 record;
  v_m2 record;
  v_riserva numeric(10,2) := 0.00;
  v_riporto_m1 numeric(10,2) := 0.00;
  v_conguaglio_totale_m1 numeric(10,2) := 0.00;
  v_fondo_cassa numeric(10,2) := 0.00;
  v_crediti numeric(10,2) := 0.00;
  v_debiti numeric(10,2) := 0.00;
  v_tot_att numeric(10,2) := 0.00;
  v_tot_pass numeric(10,2) := 0.00;
  v_debitore_id uuid := null;
  v_debitore_nome text := null;
  v_creditore_id uuid := null;
  v_creditore_nome text := null;
  v_credito_etichetta text := 'Nessun credito verso l''altro membro';
  v_debito_etichetta text := 'Nessun debito verso l''altro membro';
  v_mese_prec date := null;
  v_versato_prec date := null;
  v_is_primo_mese boolean := true;
begin
  if not public.is_member(p_fondo_id) then
    raise exception 'Accesso negato: non risulti membro di questo fondo.'
      using errcode = '42501';
  end if;

  -- Verifica se il mese è già presente nella vista calcolata
  select * into v_row
  from public.v_bilancio_mensile
  where fondo_id = p_fondo_id and mese = v_mese;

  if found then
    v_ha_riga_mese := true;

    select coalesce(
      jsonb_agg(
        jsonb_build_object(
          'user_id', dp.user_id,
          'nome', dp.nome,
          'speso', dp.speso,
          'incassato', dp.incassato,
          'contributi', dp.contributi,
          'netto', dp.netto,
          'quota', dp.quota,
          'delta', dp.delta
        ) order by dp.rn
      ),
      '[]'::jsonb
    )
    into v_dettaglio
    from public.v_dettaglio_persona_mese dp
    where dp.fondo_id = p_fondo_id and dp.mese = v_mese;

    v_riserva := v_row.riserva_iniziale;
    v_riporto_m1 := v_row.riporto_m1;
    v_conguaglio_totale_m1 := v_row.conguaglio_totale_m1;
    v_fondo_cassa := v_row.fondo_cassa;
    v_crediti := v_row.crediti_altro_membro;
    v_debiti := v_row.debiti_altro_membro;
    v_tot_att := v_row.totale_attivita;
    v_tot_pass := v_row.totale_passivita_e_netto;
    v_debitore_id := v_row.debitore_user_id;
    v_debitore_nome := v_row.debitore_nome;
    v_creditore_id := v_row.creditore_user_id;
    v_creditore_nome := v_row.creditore_nome;
    v_mese_prec := v_row.mese_precedente;
    v_versato_prec := v_row.versato_il_precedente;
    v_is_primo_mese := (v_row.mese_precedente is null);

    if v_conguaglio_totale_m1 > 0 then
      v_credito_etichetta := 'Credito verso ' || coalesce(v_row.m2_nome, 'altro membro');
      v_debito_etichetta := 'Debito verso ' || coalesce(v_row.m1_nome, 'altro membro');
    elsif v_conguaglio_totale_m1 < 0 then
      v_credito_etichetta := 'Credito verso ' || coalesce(v_row.m1_nome, 'altro membro');
      v_debito_etichetta := 'Debito verso ' || coalesce(v_row.m2_nome, 'altro membro');
    end if;

    return jsonb_build_object(
      'fondo_id', p_fondo_id,
      'mese', v_mese,
      'is_primo_mese', v_is_primo_mese,
      'totale_spese', v_row.totale_spese,
      'totale_entrate', v_row.totale_entrate,
      'totale_contributi', v_row.totale_contributi,
      'spesa_netta_da_dividere', v_row.spesa_netta_da_dividere,
      'numero_movimenti', v_row.numero_movimenti,
      'delta_mese_m1', v_row.delta_mese_m1,
      'riporto_m1', v_riporto_m1,
      'riporto_importo', abs(v_riporto_m1),
      'riporto_debitore_nome', case
        when v_riporto_m1 > 0 then v_row.m2_nome
        when v_riporto_m1 < 0 then v_row.m1_nome
        else null
      end,
      'riporto_creditore_nome', case
        when v_riporto_m1 > 0 then v_row.m1_nome
        when v_riporto_m1 < 0 then v_row.m2_nome
        else null
      end,
      'delta_mese_importo', abs(v_row.delta_mese_m1),
      'delta_mese_debitore_nome', case
        when v_row.delta_mese_m1 > 0 then v_row.m2_nome
        when v_row.delta_mese_m1 < 0 then v_row.m1_nome
        else null
      end,
      'delta_mese_creditore_nome', case
        when v_row.delta_mese_m1 > 0 then v_row.m1_nome
        when v_row.delta_mese_m1 < 0 then v_row.m2_nome
        else null
      end,
      'conguaglio_totale_m1', v_conguaglio_totale_m1,
      'conguaglio_totale_importo', abs(v_conguaglio_totale_m1),
      'debitore_user_id', v_debitore_id,
      'debitore_nome', v_debitore_nome,
      'creditore_user_id', v_creditore_id,
      'creditore_nome', v_creditore_nome,
      'riserva_iniziale', v_riserva,
      'riserva_da_chiusura', v_row.riserva_da_chiusura,
      'fondo_cassa', v_fondo_cassa,
      'conto_economico', jsonb_build_object(
        'entrate', v_row.totale_entrate,
        'contributi', v_row.totale_contributi,
        'ricavi', v_row.ricavi,
        'costi', v_row.costi,
        'utile_netto', v_row.utile_netto
      ),
      'stato_patrimoniale', jsonb_build_object(
        'fondo_cassa', v_fondo_cassa,
        'crediti', v_crediti,
        'credito_etichetta', v_credito_etichetta,
        'totale_attivita', v_tot_att,
        'debiti', v_debiti,
        'debito_etichetta', v_debito_etichetta,
        'riserva_iniziale', v_riserva,
        'utile_netto', v_row.utile_netto,
        'totale_passivita_e_netto', v_tot_pass,
        'quadra', v_row.stato_patrimoniale_quadra
      ),
      'versato_il', v_row.versato_il,
      'chiusura_esiste', v_row.chiusura_esiste,
      'mese_precedente', v_mese_prec,
      'versato_il_precedente', v_versato_prec,
      'dettaglio_persone', v_dettaglio
    );
  end if;

  -- Caso mese senza righe proprie (es. mese futuro o fondo appena creato)
  select user_id, nome into v_m1
  from public.membri
  where fondo_id = p_fondo_id
  order by user_id
  limit 1;

  select user_id, nome into v_m2
  from public.membri
  where fondo_id = p_fondo_id
  order by user_id
  offset 1 limit 1;

  select * into v_prev
  from public.v_bilancio_mensile
  where fondo_id = p_fondo_id and mese < v_mese
  order by mese desc
  limit 1;

  if found then
    v_is_primo_mese := false;
    v_riserva := v_prev.fondo_cassa;
    v_fondo_cassa := v_prev.fondo_cassa;
    v_mese_prec := v_prev.mese;
    v_versato_prec := v_prev.versato_il;
    if v_prev.versato_il is null then
      v_riporto_m1 := v_prev.conguaglio_totale_m1;
    else
      v_riporto_m1 := 0.00;
    end if;
    v_conguaglio_totale_m1 := v_riporto_m1;
    v_crediti := abs(v_conguaglio_totale_m1);
    v_debiti := abs(v_conguaglio_totale_m1);
    v_tot_att := round(v_fondo_cassa + v_crediti, 2);
    v_tot_pass := round(v_debiti + v_riserva, 2);

    if v_conguaglio_totale_m1 > 0 then
      v_debitore_id := v_m2.user_id;
      v_debitore_nome := v_m2.nome;
      v_creditore_id := v_m1.user_id;
      v_creditore_nome := v_m1.nome;
      v_credito_etichetta := 'Credito verso ' || coalesce(v_m2.nome, 'altro membro');
      v_debito_etichetta := 'Debito verso ' || coalesce(v_m1.nome, 'altro membro');
    elsif v_conguaglio_totale_m1 < 0 then
      v_debitore_id := v_m1.user_id;
      v_debitore_nome := v_m1.nome;
      v_creditore_id := v_m2.user_id;
      v_creditore_nome := v_m2.nome;
      v_credito_etichetta := 'Credito verso ' || coalesce(v_m1.nome, 'altro membro');
      v_debito_etichetta := 'Debito verso ' || coalesce(v_m2.nome, 'altro membro');
    end if;
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'user_id', m.user_id,
        'nome', m.nome,
        'speso', 0.00,
        'incassato', 0.00,
        'contributi', 0.00,
        'netto', 0.00,
        'quota', 0.00,
        'delta', 0.00
      ) order by m.user_id
    ),
    '[]'::jsonb
  )
  into v_dettaglio
  from public.membri m
  where m.fondo_id = p_fondo_id;

  return jsonb_build_object(
    'fondo_id', p_fondo_id,
    'mese', v_mese,
    'is_primo_mese', v_is_primo_mese,
    'totale_spese', 0.00,
    'totale_entrate', 0.00,
    'totale_contributi', 0.00,
    'spesa_netta_da_dividere', 0.00,
    'numero_movimenti', 0,
    'delta_mese_m1', 0.00,
    'riporto_m1', v_riporto_m1,
    'riporto_importo', abs(v_riporto_m1),
    'riporto_debitore_nome', v_debitore_nome,
    'riporto_creditore_nome', v_creditore_nome,
    'delta_mese_importo', 0.00,
    'delta_mese_debitore_nome', null,
    'delta_mese_creditore_nome', null,
    'conguaglio_totale_m1', v_conguaglio_totale_m1,
    'conguaglio_totale_importo', abs(v_conguaglio_totale_m1),
    'debitore_user_id', v_debitore_id,
    'debitore_nome', v_debitore_nome,
    'creditore_user_id', v_creditore_id,
    'creditore_nome', v_creditore_nome,
    'riserva_iniziale', v_riserva,
    'riserva_da_chiusura', false,
    'fondo_cassa', v_fondo_cassa,
    'conto_economico', jsonb_build_object(
      'entrate', 0.00,
      'contributi', 0.00,
      'ricavi', 0.00,
      'costi', 0.00,
      'utile_netto', 0.00
    ),
    'stato_patrimoniale', jsonb_build_object(
      'fondo_cassa', v_fondo_cassa,
      'crediti', v_crediti,
      'credito_etichetta', v_credito_etichetta,
      'totale_attivita', v_tot_att,
      'debiti', v_debiti,
      'debito_etichetta', v_debito_etichetta,
      'riserva_iniziale', v_riserva,
      'utile_netto', 0.00,
      'totale_passivita_e_netto', v_tot_pass,
      'quadra', (v_tot_att = v_tot_pass)
    ),
    'versato_il', null,
    'chiusura_esiste', false,
    'mese_precedente', v_mese_prec,
    'versato_il_precedente', v_versato_prec,
    'dettaglio_persone', v_dettaglio
  );
end;
$$;

-- Segna il conguaglio del mese come versato e crea/aggiorna automaticamente
-- la chiusura del mese successivo con la riserva iniziale corretta.
create or replace function public.segna_conguaglio_versato(
  p_fondo_id uuid,
  p_mese date,
  p_data_versamento date default current_date
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_mese date := date_trunc('month', p_mese)::date;
  v_mese_succ date := (date_trunc('month', p_mese) + interval '1 month')::date;
  v_stato jsonb;
  v_riserva_iniziale numeric(10,2);
  v_fondo_cassa numeric(10,2);
begin
  if not public.is_member(p_fondo_id) then
    raise exception 'Accesso negato: non risulti membro di questo fondo.'
      using errcode = '42501';
  end if;

  v_stato := public.get_situazione_mese(p_fondo_id, v_mese);
  v_riserva_iniziale := coalesce((v_stato->>'riserva_iniziale')::numeric(10,2), 0.00);
  v_fondo_cassa := coalesce((v_stato->>'fondo_cassa')::numeric(10,2), 0.00);

  -- Salva / aggiorna la chiusura del mese corrente
  insert into public.chiusure (fondo_id, mese, riserva_iniziale, versato_il)
  values (p_fondo_id, v_mese, v_riserva_iniziale, coalesce(p_data_versamento, current_date))
  on conflict (fondo_id, mese)
  do update set
    versato_il = excluded.versato_il;

  -- Ricalcola il fondo cassa usando la riserva persistita del mese corrente
  v_stato := public.get_situazione_mese(p_fondo_id, v_mese);
  v_fondo_cassa := coalesce((v_stato->>'fondo_cassa')::numeric(10,2), 0.00);

  -- Crea o aggiorna la riga del mese successivo con la nuova riserva iniziale
  insert into public.chiusure (fondo_id, mese, riserva_iniziale, versato_il)
  values (p_fondo_id, v_mese_succ, v_fondo_cassa, null)
  on conflict (fondo_id, mese)
  do update set
    riserva_iniziale = excluded.riserva_iniziale;

  return public.get_situazione_mese(p_fondo_id, v_mese);
end;
$$;

-- Annulla il versamento del conguaglio (rimette versato_il = null)
create or replace function public.annulla_conguaglio_versato(
  p_fondo_id uuid,
  p_mese date
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_mese date := date_trunc('month', p_mese)::date;
begin
  if not public.is_member(p_fondo_id) then
    raise exception 'Accesso negato: non risulti membro di questo fondo.'
      using errcode = '42501';
  end if;

  update public.chiusure
  set versato_il = null
  where fondo_id = p_fondo_id
    and date_trunc('month', mese)::date = v_mese;

  return public.get_situazione_mese(p_fondo_id, v_mese);
end;
$$;

-- Imposta o aggiorna manualmente la riserva iniziale del mese
-- (utile soprattutto per inizializzare il primissimo mese del fondo).
create or replace function public.imposta_riserva_iniziale(
  p_fondo_id uuid,
  p_mese date,
  p_riserva numeric
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_mese date := date_trunc('month', p_mese)::date;
begin
  if not public.is_member(p_fondo_id) then
    raise exception 'Accesso negato: non risulti membro di questo fondo.'
      using errcode = '42501';
  end if;

  insert into public.chiusure (fondo_id, mese, riserva_iniziale, versato_il)
  values (p_fondo_id, v_mese, round(coalesce(p_riserva, 0), 2)::numeric(10,2), null)
  on conflict (fondo_id, mese)
  do update set
    riserva_iniziale = excluded.riserva_iniziale;

  return public.get_situazione_mese(p_fondo_id, v_mese);
end;
$$;
