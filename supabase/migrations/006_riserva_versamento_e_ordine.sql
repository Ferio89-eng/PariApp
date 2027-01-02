-- Migrazione 006: la riserva non dipende dal versamento, ordine alfabetico dei membri,
-- arrotondamento half-up in numeric. Non modifica le riserve già salvate in chiusure.
-- Eseguire dopo 000, 001, 002, 003, 004 e 005.

-- Prima persona = nome primo in ordine alfabetico italiano, senza distinzione di maiuscole.
create or replace view public.v_dettaglio_persona_mese
with (security_invoker = true) as
with membri_ordinati as (
  select
    fondo_id,
    user_id,
    nome,
    row_number() over (
      partition by fondo_id
      order by lower(nome) collate "it-IT-x-icu", user_id
    )::integer as rn,
    count(*) over (partition by fondo_id)::integer as num_membri
  from public.membri
),
totali_persona as (
  select
    fondo_id,
    date_trunc('month', mese)::date as mese,
    persona as user_id,
    coalesce(sum(importo) filter (where tipo = 'spesa'), 0)::numeric(10,2) as speso,
    coalesce(sum(importo) filter (where tipo = 'entrata'), 0)::numeric(10,2) as incassato,
    coalesce(sum(importo) filter (where tipo = 'contributo'), 0)::numeric(10,2) as contributi
  from public.movimenti
  group by fondo_id, date_trunc('month', mese)::date, persona
),
base as (
  select
    r.fondo_id,
    r.mese,
    m.user_id,
    m.nome,
    m.rn,
    m.num_membri,
    r.spesa_netta_da_dividere,
    coalesce(tp.speso, 0)::numeric(10,2) as speso,
    coalesce(tp.incassato, 0)::numeric(10,2) as incassato,
    coalesce(tp.contributi, 0)::numeric(10,2) as contributi,
    (coalesce(tp.speso, 0) - coalesce(tp.incassato, 0))::numeric(10,2) as netto
  from public.v_riepilogo_movimenti_mese r
  join membri_ordinati m
    on m.fondo_id = r.fondo_id
  left join totali_persona tp
    on tp.fondo_id = r.fondo_id
   and tp.mese = r.mese
   and tp.user_id = m.user_id
),
quote as (
  select
    b.*,
    -- round(numeric) in PostgreSQL è half-up sui valori positivi: 45,005 → 45,01.
    round(b.spesa_netta_da_dividere / nullif(b.num_membri, 0), 2)::numeric(10,2) as quota_base,
    first_value(b.netto) over (
      partition by b.fondo_id, b.mese order by b.rn
    )::numeric(10,2) as netto_m1
  from base b
)
select
  q.fondo_id,
  q.mese,
  q.user_id,
  q.nome,
  q.rn,
  q.num_membri,
  q.speso,
  q.incassato,
  q.contributi,
  q.netto,
  case
    when q.num_membri = 2 and q.rn = 2 then
      round(q.spesa_netta_da_dividere - q.quota_base, 2)::numeric(10,2)
    else
      coalesce(q.quota_base, 0)::numeric(10,2)
  end as quota,
  case
    when q.num_membri = 2 and q.rn = 2 then
      (-round(q.netto_m1 - q.quota_base, 2))::numeric(10,2)
    else
      round(q.netto - coalesce(q.quota_base, 0), 2)::numeric(10,2)
  end as delta
from quote q;

-- Riporto con segno: positivo se la prima persona è creditrice.
create or replace view public.v_bilancio_mensile
with (security_invoker = true) as
with recursive coppie as (
  select
    fondo_id,
    max(user_id::text) filter (where rn = 1)::uuid as m1_id,
    max(nome) filter (where rn = 1) as m1_nome,
    max(user_id::text) filter (where rn = 2)::uuid as m2_id,
    max(nome) filter (where rn = 2) as m2_nome,
    max(num_membri) as num_membri
  from (
    select
      fondo_id,
      user_id,
      nome,
      row_number() over (
        partition by fondo_id
        order by lower(nome) collate "it-IT-x-icu", user_id
      )::integer as rn,
      count(*) over (partition by fondo_id)::integer as num_membri
    from public.membri
  ) x
  group by fondo_id
),
base_mesi as (
  select
    r.fondo_id,
    r.mese,
    row_number() over (partition by r.fondo_id order by r.mese)::integer as seq,
    r.totale_spese,
    r.totale_entrate,
    r.totale_contributi,
    r.spesa_netta_da_dividere,
    r.numero_movimenti,
    coalesce(dp.delta, 0)::numeric(10,2) as delta_mese_m1,
    ch.riserva_iniziale as chiusura_riserva_iniziale,
    ch.versato_il,
    (ch.fondo_id is not null) as chiusura_esiste,
    c.m1_id,
    c.m1_nome,
    c.m2_id,
    c.m2_nome,
    c.num_membri
  from public.v_riepilogo_movimenti_mese r
  left join coppie c
    on c.fondo_id = r.fondo_id
  left join public.v_dettaglio_persona_mese dp
    on dp.fondo_id = r.fondo_id
   and dp.mese = r.mese
   and dp.rn = 1
  left join public.chiusure ch
    on ch.fondo_id = r.fondo_id
   and date_trunc('month', ch.mese)::date = r.mese
),
ricorsione as (
  select
    b.fondo_id,
    b.mese,
    b.seq,
    b.totale_spese,
    b.totale_entrate,
    b.totale_contributi,
    b.spesa_netta_da_dividere,
    b.numero_movimenti,
    b.delta_mese_m1,
    0.00::numeric(10,2) as riporto_m1,
    b.delta_mese_m1 as conguaglio_totale_m1,
    coalesce(b.chiusura_riserva_iniziale, 0.00)::numeric(10,2) as riserva_iniziale,
    round(
      coalesce(b.chiusura_riserva_iniziale, 0.00)
      + b.totale_entrate
      + b.totale_contributi
      - b.totale_spese,
      2
    )::numeric(10,2) as fondo_cassa,
    b.versato_il,
    b.chiusura_esiste,
    (b.chiusura_riserva_iniziale is not null) as riserva_da_chiusura,
    null::date as mese_precedente,
    null::date as versato_il_precedente,
    b.m1_id,
    b.m1_nome,
    b.m2_id,
    b.m2_nome,
    b.num_membri
  from base_mesi b
  where b.seq = 1

  union all

  select
    b.fondo_id,
    b.mese,
    b.seq,
    b.totale_spese,
    b.totale_entrate,
    b.totale_contributi,
    b.spesa_netta_da_dividere,
    b.numero_movimenti,
    b.delta_mese_m1,
    case
      when prev.versato_il is null then prev.conguaglio_totale_m1
      else 0.00::numeric(10,2)
    end as riporto_m1,
    round(
      b.delta_mese_m1 + case
        when prev.versato_il is null then prev.conguaglio_totale_m1
        else 0.00::numeric(10,2)
      end,
      2
    )::numeric(10,2) as conguaglio_totale_m1,
    coalesce(b.chiusura_riserva_iniziale, prev.fondo_cassa)::numeric(10,2) as riserva_iniziale,
    round(
      coalesce(b.chiusura_riserva_iniziale, prev.fondo_cassa)
      + b.totale_entrate
      + b.totale_contributi
      - b.totale_spese,
      2
    )::numeric(10,2) as fondo_cassa,
    b.versato_il,
    b.chiusura_esiste,
    (b.chiusura_riserva_iniziale is not null) as riserva_da_chiusura,
    prev.mese as mese_precedente,
    prev.versato_il as versato_il_precedente,
    b.m1_id,
    b.m1_nome,
    b.m2_id,
    b.m2_nome,
    b.num_membri
  from base_mesi b
  join ricorsione prev
    on prev.fondo_id = b.fondo_id
   and b.seq = prev.seq + 1
)
select
  r.fondo_id,
  r.mese,
  r.totale_spese,
  r.totale_entrate,
  r.totale_contributi,
  r.spesa_netta_da_dividere,
  r.numero_movimenti,
  r.delta_mese_m1,
  r.riporto_m1,
  r.conguaglio_totale_m1,
  abs(r.conguaglio_totale_m1)::numeric(10,2) as conguaglio_totale_importo,
  case
    when r.conguaglio_totale_m1 > 0 then r.m2_id
    when r.conguaglio_totale_m1 < 0 then r.m1_id
    else null
  end as debitore_user_id,
  case
    when r.conguaglio_totale_m1 > 0 then r.m2_nome
    when r.conguaglio_totale_m1 < 0 then r.m1_nome
    else null
  end as debitore_nome,
  case
    when r.conguaglio_totale_m1 > 0 then r.m1_id
    when r.conguaglio_totale_m1 < 0 then r.m2_id
    else null
  end as creditore_user_id,
  case
    when r.conguaglio_totale_m1 > 0 then r.m1_nome
    when r.conguaglio_totale_m1 < 0 then r.m2_nome
    else null
  end as creditore_nome,
  r.riserva_iniziale,
  r.fondo_cassa,
  round(r.totale_entrate + r.totale_contributi, 2)::numeric(10,2) as ricavi,
  r.totale_spese as costi,
  round((r.totale_entrate + r.totale_contributi) - r.totale_spese, 2)::numeric(10,2) as utile_netto,
  abs(r.conguaglio_totale_m1)::numeric(10,2) as crediti_altro_membro,
  abs(r.conguaglio_totale_m1)::numeric(10,2) as debiti_altro_membro,
  round(r.fondo_cassa + abs(r.conguaglio_totale_m1), 2)::numeric(10,2) as totale_attivita,
  round(
    abs(r.conguaglio_totale_m1)
    + r.riserva_iniziale
    + ((r.totale_entrate + r.totale_contributi) - r.totale_spese),
    2
  )::numeric(10,2) as totale_passivita_e_netto,
  (
    round(r.fondo_cassa + abs(r.conguaglio_totale_m1), 2)
    = round(
        abs(r.conguaglio_totale_m1)
        + r.riserva_iniziale
        + ((r.totale_entrate + r.totale_contributi) - r.totale_spese),
        2
      )
  ) as stato_patrimoniale_quadra,
  r.versato_il,
  r.chiusura_esiste,
  r.riserva_da_chiusura,
  r.mese_precedente,
  r.versato_il_precedente,
  r.m1_id,
  r.m1_nome,
  r.m2_id,
  r.m2_nome,
  r.num_membri
from ricorsione r;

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

  select * into v_row
  from public.v_bilancio_mensile
  where fondo_id = p_fondo_id and mese = v_mese;

  if found then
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

  select user_id, nome into v_m1
  from public.membri
  where fondo_id = p_fondo_id
  order by lower(nome) collate "it-IT-x-icu", user_id
  limit 1;

  select user_id, nome into v_m2
  from public.membri
  where fondo_id = p_fondo_id
  order by lower(nome) collate "it-IT-x-icu", user_id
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
      ) order by lower(m.nome) collate "it-IT-x-icu", m.user_id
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

-- Crea la chiusura solo se manca. Non aggiorna una riserva già salvata.
create or replace function public.assicura_chiusura_mese(
  p_fondo_id uuid,
  p_mese date
)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_mese date := date_trunc('month', p_mese)::date;
  v_mese_prec date := (date_trunc('month', p_mese) - interval '1 month')::date;
  v_esiste boolean := false;
  v_ha_precedente boolean := false;
  v_prev jsonb;
  v_riserva numeric(10,2) := 0.00;
begin
  if not public.is_member(p_fondo_id) then
    raise exception 'Accesso negato: non risulti membro di questo fondo.'
      using errcode = '42501';
  end if;

  select exists (
    select 1
    from public.chiusure c
    where c.fondo_id = p_fondo_id
      and date_trunc('month', c.mese)::date = v_mese
  ) into v_esiste;

  if v_esiste then
    return;
  end if;

  select exists (
    select 1 from public.movimenti m
    where m.fondo_id = p_fondo_id
      and date_trunc('month', m.mese)::date < v_mese
    union all
    select 1 from public.chiusure c
    where c.fondo_id = p_fondo_id
      and date_trunc('month', c.mese)::date < v_mese
  ) into v_ha_precedente;

  if v_ha_precedente then
    v_prev := public.get_situazione_mese(p_fondo_id, v_mese_prec);
    v_riserva := coalesce((v_prev->>'fondo_cassa')::numeric(10,2), 0.00);
  end if;

  insert into public.chiusure (fondo_id, mese, riserva_iniziale, versato_il)
  values (p_fondo_id, v_mese, v_riserva, null)
  on conflict (fondo_id, mese) do nothing;
end;
$$;

-- Segna il conguaglio: imposta versato_il sul mese e sui mesi precedenti ancora aperti.
-- Non modifica la riserva di nessun mese già salvato.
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
  v_data date := coalesce(p_data_versamento, current_date);
  v_cursore date;
  v_primo date;
begin
  if not public.is_member(p_fondo_id) then
    raise exception 'Accesso negato: non risulti membro di questo fondo.'
      using errcode = '42501';
  end if;

  select min(mese) into v_primo
  from (
    select date_trunc('month', m.mese)::date as mese
    from public.movimenti m
    where m.fondo_id = p_fondo_id
    union
    select date_trunc('month', c.mese)::date
    from public.chiusure c
    where c.fondo_id = p_fondo_id
    union
    select v_mese
  ) mesi;

  v_cursore := coalesce(v_primo, v_mese);

  while v_cursore <= v_mese loop
    perform public.assicura_chiusura_mese(p_fondo_id, v_cursore);

    update public.chiusure
    set versato_il = v_data
    where fondo_id = p_fondo_id
      and date_trunc('month', mese)::date = v_cursore
      and versato_il is null;

    v_cursore := (v_cursore + interval '1 month')::date;
  end loop;

  return public.get_situazione_mese(p_fondo_id, v_mese);
end;
$$;

-- Annulla solo versato_il. Si ferma se un mese successivo risulta già versato.
-- Non ripristina e non modifica alcuna riserva.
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
  v_successivo_versato boolean := false;
begin
  if not public.is_member(p_fondo_id) then
    raise exception 'Accesso negato: non risulti membro di questo fondo.'
      using errcode = '42501';
  end if;

  select exists (
    select 1
    from public.chiusure c
    where c.fondo_id = p_fondo_id
      and date_trunc('month', c.mese)::date > v_mese
      and c.versato_il is not null
  ) into v_successivo_versato;

  if v_successivo_versato then
    raise exception 'Non puoi annullare il versamento: un mese successivo risulta già versato. Annulla prima il versamento del mese successivo.'
      using errcode = 'P0001';
  end if;

  update public.chiusure
  set versato_il = null
  where fondo_id = p_fondo_id
    and date_trunc('month', mese)::date = v_mese;

  return public.get_situazione_mese(p_fondo_id, v_mese);
end;
$$;

-- Il ripristino della riserva non usa più la cancellazione delle chiusure.
drop policy if exists pari_chiusure_delete on public.chiusure;
revoke delete on public.chiusure from authenticated;

revoke all on function public.get_situazione_mese(uuid, date) from anon, public;
revoke all on function public.assicura_chiusura_mese(uuid, date) from anon, public;
revoke all on function public.segna_conguaglio_versato(uuid, date, date) from anon, public;
revoke all on function public.annulla_conguaglio_versato(uuid, date) from anon, public;
grant execute on function public.get_situazione_mese(uuid, date) to authenticated;
grant execute on function public.assicura_chiusura_mese(uuid, date) to authenticated;
grant execute on function public.segna_conguaglio_versato(uuid, date, date) to authenticated;
grant execute on function public.annulla_conguaglio_versato(uuid, date) to authenticated;
