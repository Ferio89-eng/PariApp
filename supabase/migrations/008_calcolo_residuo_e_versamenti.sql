-- Migrazione 008: residuo, riporto, credito e debito calcolati in SQL con numeric.
-- I versamenti non toccano fondo cassa, riserva, ricavi, costi o utile.
-- Non legge e non scrive chiusure.versato_il. Non modifica riserve già salvate.
-- Eseguire dopo 007.

-- Saldo del mese dal punto di vista della prima persona. Zero prima dell'avvio.
create or replace function public.saldo_mese(
  p_fondo_id uuid,
  p_mese date
)
returns numeric
language plpgsql
stable
security invoker
set search_path = public
as $$
declare
  v_mese date := date_trunc('month', p_mese)::date;
  v_dal date;
  v_saldo numeric(10,2) := 0.00;
begin
  select f.conguaglio_dal into v_dal
  from public.fondi f
  where f.id = p_fondo_id;

  if v_dal is null or v_mese < v_dal then
    return 0.00;
  end if;

  select coalesce(dp.delta, 0)::numeric(10,2) into v_saldo
  from public.v_dettaglio_persona_mese dp
  where dp.fondo_id = p_fondo_id
    and dp.mese = v_mese
    and dp.rn = 1;

  return coalesce(v_saldo, 0.00);
end;
$$;

-- Versamento firmato: +importo se la seconda persona versa alla prima.
create or replace function public.versamenti_firmati(
  p_fondo_id uuid,
  p_mese_max date,
  p_fino_data date default null,
  p_mese_esatto date default null
)
returns numeric
language plpgsql
stable
security invoker
set search_path = public
as $$
declare
  v_dal date;
  v_m1 uuid;
  v_m2 uuid;
  v_somma numeric(10,2) := 0.00;
begin
  select f.conguaglio_dal into v_dal
  from public.fondi f
  where f.id = p_fondo_id;

  select m.user_id into v_m1
  from public.membri m
  where m.fondo_id = p_fondo_id
  order by lower(m.nome) collate "it-IT-x-icu", m.user_id
  limit 1;

  select m.user_id into v_m2
  from public.membri m
  where m.fondo_id = p_fondo_id
  order by lower(m.nome) collate "it-IT-x-icu", m.user_id
  offset 1 limit 1;

  select coalesce(sum(
    case
      when v.da = v_m2 and v.a = v_m1 then v.importo
      when v.da = v_m1 and v.a = v_m2 then -v.importo
      else 0
    end
  ), 0)::numeric(10,2)
  into v_somma
  from public.versamenti v
  where v.fondo_id = p_fondo_id
    and v.mese >= v_dal
    and v.mese <= date_trunc('month', p_mese_max)::date
    and (p_mese_esatto is null or v.mese = date_trunc('month', p_mese_esatto)::date)
    and (p_fino_data is null or v.data <= p_fino_data);

  return coalesce(v_somma, 0.00);
end;
$$;

-- Residuo "oggi": tutti i versamenti con mese <= M, qualunque sia la data.
create or replace function public.residuo_oggi(
  p_fondo_id uuid,
  p_mese date
)
returns numeric
language plpgsql
stable
security invoker
set search_path = public
as $$
declare
  v_mese date := date_trunc('month', p_mese)::date;
  v_dal date;
  v_saldi numeric(10,2) := 0.00;
begin
  select f.conguaglio_dal into v_dal
  from public.fondi f
  where f.id = p_fondo_id;

  if v_dal is null or v_mese < v_dal then
    return 0.00;
  end if;

  select coalesce(sum(public.saldo_mese(p_fondo_id, gs::date)), 0)::numeric(10,2)
  into v_saldi
  from generate_series(v_dal, v_mese, interval '1 month') gs;

  return round(
    coalesce(v_saldi, 0) - public.versamenti_firmati(p_fondo_id, v_mese, null, null),
    2
  )::numeric(10,2);
end;
$$;

-- Residuo a fine mese: solo versamenti con data entro l'ultimo giorno e mese <= M.
create or replace function public.residuo_fine_mese(
  p_fondo_id uuid,
  p_mese date
)
returns numeric
language plpgsql
stable
security invoker
set search_path = public
as $$
declare
  v_mese date := date_trunc('month', p_mese)::date;
  v_dal date;
  v_fine date;
  v_saldi numeric(10,2) := 0.00;
begin
  select f.conguaglio_dal into v_dal
  from public.fondi f
  where f.id = p_fondo_id;

  if v_dal is null or v_mese < v_dal then
    return 0.00;
  end if;

  v_fine := (v_mese + interval '1 month - 1 day')::date;

  select coalesce(sum(public.saldo_mese(p_fondo_id, gs::date)), 0)::numeric(10,2)
  into v_saldi
  from generate_series(v_dal, v_mese, interval '1 month') gs;

  return round(
    coalesce(v_saldi, 0) - public.versamenti_firmati(p_fondo_id, v_mese, v_fine, null),
    2
  )::numeric(10,2);
end;
$$;

create or replace function public.riporto_residuo_mese(
  p_fondo_id uuid,
  p_mese date
)
returns numeric
language plpgsql
stable
security invoker
set search_path = public
as $$
declare
  v_mese date := date_trunc('month', p_mese)::date;
  v_dal date;
begin
  select f.conguaglio_dal into v_dal
  from public.fondi f
  where f.id = p_fondo_id;

  if v_dal is null or v_mese <= v_dal then
    return 0.00;
  end if;

  return public.residuo_oggi(p_fondo_id, (v_mese - interval '1 month')::date);
end;
$$;

-- Mese più vecchio con residuo diverso da zero il cui debitore è chi versa.
create or replace function public.mese_imputazione_default(
  p_fondo_id uuid,
  p_da uuid,
  p_mese_vista date
)
returns date
language plpgsql
stable
security invoker
set search_path = public
as $$
declare
  v_dal date;
  v_fine date;
  v_mese date;
  v_residuo numeric(10,2);
  v_m1 uuid;
  v_debitore uuid;
begin
  select f.conguaglio_dal into v_dal
  from public.fondi f
  where f.id = p_fondo_id;

  if v_dal is null then
    return null;
  end if;

  select m.user_id into v_m1
  from public.membri m
  where m.fondo_id = p_fondo_id
  order by lower(m.nome) collate "it-IT-x-icu", m.user_id
  limit 1;

  select max(x.mese) into v_fine
  from (
    select date_trunc('month', m.mese)::date as mese
    from public.movimenti m
    where m.fondo_id = p_fondo_id
    union
    select date_trunc('month', c.mese)::date
    from public.chiusure c
    where c.fondo_id = p_fondo_id
    union
    select date_trunc('month', v.mese)::date
    from public.versamenti v
    where v.fondo_id = p_fondo_id
    union
    select date_trunc('month', p_mese_vista)::date
  ) x;

  v_fine := greatest(coalesce(v_fine, v_dal), v_dal);

  for v_mese in
    select gs::date
    from generate_series(v_dal, v_fine, interval '1 month') gs
  loop
    v_residuo := public.residuo_oggi(p_fondo_id, v_mese);
    if v_residuo = 0 then
      continue;
    end if;
    -- residuo positivo: debitore è la seconda persona; negativo: la prima.
    if v_residuo > 0 then
      select m.user_id into v_debitore
      from public.membri m
      where m.fondo_id = p_fondo_id
      order by lower(m.nome) collate "it-IT-x-icu", m.user_id
      offset 1 limit 1;
    else
      v_debitore := v_m1;
    end if;
    if v_debitore = p_da then
      return v_mese;
    end if;
  end loop;

  return null;
end;
$$;

create or replace function public.proposta_versamento(
  p_fondo_id uuid,
  p_mese date
)
returns jsonb
language plpgsql
stable
security invoker
set search_path = public
as $$
declare
  v_mese date := date_trunc('month', p_mese)::date;
  v_residuo numeric(10,2);
  v_m1 record;
  v_m2 record;
  v_da uuid;
  v_a uuid;
  v_da_nome text;
  v_a_nome text;
  v_mese_imp date;
  v_residuo_imp numeric(10,2);
begin
  if not public.is_member(p_fondo_id) then
    raise exception 'Accesso negato: non risulti membro di questo fondo.'
      using errcode = '42501';
  end if;

  select m.user_id, m.nome into v_m1
  from public.membri m
  where m.fondo_id = p_fondo_id
  order by lower(m.nome) collate "it-IT-x-icu", m.user_id
  limit 1;

  select m.user_id, m.nome into v_m2
  from public.membri m
  where m.fondo_id = p_fondo_id
  order by lower(m.nome) collate "it-IT-x-icu", m.user_id
  offset 1 limit 1;

  v_residuo := public.residuo_oggi(p_fondo_id, v_mese);

  if v_residuo > 0 then
    v_da := v_m2.user_id;
    v_a := v_m1.user_id;
    v_da_nome := v_m2.nome;
    v_a_nome := v_m1.nome;
  elsif v_residuo < 0 then
    v_da := v_m1.user_id;
    v_a := v_m2.user_id;
    v_da_nome := v_m1.nome;
    v_a_nome := v_m2.nome;
  else
    return jsonb_build_object(
      'da', null,
      'a', null,
      'da_nome', null,
      'a_nome', null,
      'mese', null,
      'importo', 0.00,
      'residuo', 0.00
    );
  end if;

  v_mese_imp := public.mese_imputazione_default(p_fondo_id, v_da, v_mese);
  if v_mese_imp is null then
    v_mese_imp := v_mese;
  end if;
  v_residuo_imp := public.residuo_oggi(p_fondo_id, v_mese_imp);

  return jsonb_build_object(
    'da', v_da,
    'a', v_a,
    'da_nome', v_da_nome,
    'a_nome', v_a_nome,
    'mese', v_mese_imp,
    'importo', abs(v_residuo_imp),
    'residuo', v_residuo_imp
  );
end;
$$;

-- Vista di cassa e conto economico. Il riporto non dipende più da versato_il.
drop view if exists public.v_bilancio_mensile;

create view public.v_bilancio_mensile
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
    coalesce(b.chiusura_riserva_iniziale, 0.00)::numeric(10,2) as riserva_iniziale,
    round(
      coalesce(b.chiusura_riserva_iniziale, 0.00)
      + b.totale_entrate
      + b.totale_contributi
      - b.totale_spese,
      2
    )::numeric(10,2) as fondo_cassa,
    b.chiusura_esiste,
    (b.chiusura_riserva_iniziale is not null) as riserva_da_chiusura,
    null::date as mese_precedente,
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
    coalesce(b.chiusura_riserva_iniziale, prev.fondo_cassa)::numeric(10,2) as riserva_iniziale,
    round(
      coalesce(b.chiusura_riserva_iniziale, prev.fondo_cassa)
      + b.totale_entrate
      + b.totale_contributi
      - b.totale_spese,
      2
    )::numeric(10,2) as fondo_cassa,
    b.chiusura_esiste,
    (b.chiusura_riserva_iniziale is not null) as riserva_da_chiusura,
    prev.mese as mese_precedente,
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
  r.riserva_iniziale,
  r.fondo_cassa,
  round(r.totale_entrate + r.totale_contributi, 2)::numeric(10,2) as ricavi,
  r.totale_spese as costi,
  round((r.totale_entrate + r.totale_contributi) - r.totale_spese, 2)::numeric(10,2) as utile_netto,
  r.chiusura_esiste,
  r.riserva_da_chiusura,
  r.mese_precedente,
  r.m1_id,
  r.m1_nome,
  r.m2_id,
  r.m2_nome,
  r.num_membri
from ricorsione r;

revoke all on public.v_bilancio_mensile from anon, public;
grant select on public.v_bilancio_mensile to authenticated;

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
  v_versamenti jsonb;
  v_proposta jsonb;
  v_m1 record;
  v_m2 record;
  v_dal date;
  v_attivo boolean := false;
  v_riserva numeric(10,2) := 0.00;
  v_fondo_cassa numeric(10,2) := 0.00;
  v_utile numeric(10,2) := 0.00;
  v_saldo numeric(10,2) := 0.00;
  v_riporto numeric(10,2) := 0.00;
  v_residuo numeric(10,2) := 0.00;
  v_residuo_fine numeric(10,2) := 0.00;
  v_versati_mese numeric(10,2) := 0.00;
  v_dovuto numeric(10,2) := 0.00;
  v_crediti numeric(10,2) := 0.00;
  v_tot_att numeric(10,2) := 0.00;
  v_tot_pass numeric(10,2) := 0.00;
  v_debitore_id uuid := null;
  v_debitore_nome text := null;
  v_creditore_id uuid := null;
  v_creditore_nome text := null;
  v_credito_etichetta text := '';
  v_debito_etichetta text := '';
  v_mese_prec date := null;
  v_is_primo_mese boolean := true;
  v_chiusura boolean := false;
  v_riserva_da_chiusura boolean := false;
  v_spese numeric(10,2) := 0.00;
  v_entrate numeric(10,2) := 0.00;
  v_contributi numeric(10,2) := 0.00;
  v_netta numeric(10,2) := 0.00;
  v_nmov integer := 0;
  v_delta numeric(10,2) := 0.00;
  v_ricavi numeric(10,2) := 0.00;
  v_costi numeric(10,2) := 0.00;
  v_trovato boolean := false;
begin
  if not public.is_member(p_fondo_id) then
    raise exception 'Accesso negato: non risulti membro di questo fondo.'
      using errcode = '42501';
  end if;

  select f.conguaglio_dal into v_dal
  from public.fondi f
  where f.id = p_fondo_id;

  v_attivo := v_dal is not null and v_mese >= v_dal;

  select m.user_id, m.nome into v_m1
  from public.membri m
  where m.fondo_id = p_fondo_id
  order by lower(m.nome) collate "it-IT-x-icu", m.user_id
  limit 1;

  select m.user_id, m.nome into v_m2
  from public.membri m
  where m.fondo_id = p_fondo_id
  order by lower(m.nome) collate "it-IT-x-icu", m.user_id
  offset 1 limit 1;

  select * into v_row
  from public.v_bilancio_mensile
  where fondo_id = p_fondo_id and mese = v_mese;

  v_trovato := found;

  if v_trovato then
    v_riserva := v_row.riserva_iniziale;
    v_fondo_cassa := v_row.fondo_cassa;
    v_utile := v_row.utile_netto;
    v_mese_prec := v_row.mese_precedente;
    v_is_primo_mese := (v_row.mese_precedente is null);
    v_chiusura := v_row.chiusura_esiste;
    v_riserva_da_chiusura := v_row.riserva_da_chiusura;
    v_spese := v_row.totale_spese;
    v_entrate := v_row.totale_entrate;
    v_contributi := v_row.totale_contributi;
    v_netta := v_row.spesa_netta_da_dividere;
    v_nmov := v_row.numero_movimenti;
    v_delta := v_row.delta_mese_m1;
    v_ricavi := v_row.ricavi;
    v_costi := v_row.costi;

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
  else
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
  end if;

  if v_attivo then
    v_saldo := public.saldo_mese(p_fondo_id, v_mese);
    v_riporto := public.riporto_residuo_mese(p_fondo_id, v_mese);
    v_residuo := public.residuo_oggi(p_fondo_id, v_mese);
    v_residuo_fine := public.residuo_fine_mese(p_fondo_id, v_mese);
    v_versati_mese := abs(public.versamenti_firmati(p_fondo_id, v_mese, null, v_mese));
    v_dovuto := abs(round(v_saldo + v_riporto, 2));
  end if;

  -- Riepilogo: verso del residuo di oggi.
  if v_residuo > 0 then
    v_debitore_id := v_m2.user_id;
    v_debitore_nome := v_m2.nome;
    v_creditore_id := v_m1.user_id;
    v_creditore_nome := v_m1.nome;
  elsif v_residuo < 0 then
    v_debitore_id := v_m1.user_id;
    v_debitore_nome := v_m1.nome;
    v_creditore_id := v_m2.user_id;
    v_creditore_nome := v_m2.nome;
  end if;

  -- Bilancio: credito e debito dal residuo a fine mese.
  v_crediti := abs(v_residuo_fine);
  if v_residuo_fine > 0 then
    v_credito_etichetta := 'Credito verso ' || coalesce(v_m2.nome, 'altro membro');
    v_debito_etichetta := 'Debito verso ' || coalesce(v_m1.nome, 'altro membro');
  elsif v_residuo_fine < 0 then
    v_credito_etichetta := 'Credito verso ' || coalesce(v_m1.nome, 'altro membro');
    v_debito_etichetta := 'Debito verso ' || coalesce(v_m2.nome, 'altro membro');
  end if;

  v_tot_att := round(v_fondo_cassa + v_crediti, 2);
  v_tot_pass := round(v_crediti + v_riserva + v_utile, 2);

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', v.id,
        'data', v.data,
        'mese', v.mese,
        'importo', v.importo,
        'da', v.da,
        'a', v.a,
        'da_nome', md.nome,
        'a_nome', ma.nome
      ) order by v.data, v.creato_il
    ),
    '[]'::jsonb
  )
  into v_versamenti
  from public.versamenti v
  join public.membri md on md.fondo_id = v.fondo_id and md.user_id = v.da
  join public.membri ma on ma.fondo_id = v.fondo_id and ma.user_id = v.a
  where v.fondo_id = p_fondo_id
    and v.mese = v_mese;

  if v_attivo then
    v_proposta := public.proposta_versamento(p_fondo_id, v_mese);
  else
    v_proposta := jsonb_build_object(
      'da', null, 'a', null, 'da_nome', null, 'a_nome', null,
      'mese', null, 'importo', 0.00, 'residuo', 0.00
    );
  end if;

  return jsonb_build_object(
    'fondo_id', p_fondo_id,
    'mese', v_mese,
    'is_primo_mese', v_is_primo_mese,
    'conguaglio_dal', v_dal,
    'conguaglio_attivo', v_attivo,
    'mese_prima_avvio', not v_attivo,
    'totale_spese', v_spese,
    'totale_entrate', v_entrate,
    'totale_contributi', v_contributi,
    'spesa_netta_da_dividere', v_netta,
    'numero_movimenti', v_nmov,
    'delta_mese_m1', case when v_attivo then v_saldo else v_delta end,
    'riporto_m1', v_riporto,
    'riporto_importo', abs(v_riporto),
    'riporto_debitore_nome', case
      when v_riporto > 0 then v_m2.nome
      when v_riporto < 0 then v_m1.nome
      else null
    end,
    'riporto_creditore_nome', case
      when v_riporto > 0 then v_m1.nome
      when v_riporto < 0 then v_m2.nome
      else null
    end,
    'delta_mese_importo', case when v_attivo then abs(v_saldo) else 0.00 end,
    'delta_mese_debitore_nome', case
      when v_attivo and v_saldo > 0 then v_m2.nome
      when v_attivo and v_saldo < 0 then v_m1.nome
      else null
    end,
    'delta_mese_creditore_nome', case
      when v_attivo and v_saldo > 0 then v_m1.nome
      when v_attivo and v_saldo < 0 then v_m2.nome
      else null
    end,
    'conguaglio_totale_m1', v_residuo,
    'conguaglio_totale_importo', abs(v_residuo),
    'residuo_m1', v_residuo,
    'residuo_importo', abs(v_residuo),
    'residuo_fine_mese', v_residuo_fine,
    'versato_finora', v_versati_mese,
    'dovuto_mese', v_dovuto,
    'resta', abs(v_residuo),
    'in_pari', v_attivo and v_residuo = 0,
    'debitore_user_id', v_debitore_id,
    'debitore_nome', v_debitore_nome,
    'creditore_user_id', v_creditore_id,
    'creditore_nome', v_creditore_nome,
    'riserva_iniziale', v_riserva,
    'riserva_da_chiusura', v_riserva_da_chiusura,
    'fondo_cassa', v_fondo_cassa,
    'conto_economico', jsonb_build_object(
      'entrate', v_entrate,
      'contributi', v_contributi,
      'ricavi', v_ricavi,
      'costi', v_costi,
      'utile_netto', v_utile
    ),
    'stato_patrimoniale', jsonb_build_object(
      'fondo_cassa', v_fondo_cassa,
      'crediti', v_crediti,
      'credito_etichetta', v_credito_etichetta,
      'totale_attivita', v_tot_att,
      'debiti', v_crediti,
      'debito_etichetta', v_debito_etichetta,
      'riserva_iniziale', v_riserva,
      'utile_netto', v_utile,
      'totale_passivita_e_netto', v_tot_pass,
      'quadra', (v_tot_att = v_tot_pass)
    ),
    'chiusura_esiste', v_chiusura,
    'mese_precedente', v_mese_prec,
    'versamenti', v_versamenti,
    'proposta', v_proposta,
    'dettaglio_persone', coalesce(v_dettaglio, '[]'::jsonb)
  );
end;
$$;

create or replace function public.registra_versamento(
  p_fondo_id uuid,
  p_data date,
  p_mese date,
  p_importo numeric,
  p_da uuid,
  p_a uuid
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_mese date := date_trunc('month', p_mese)::date;
  v_importo numeric(10,2) := round(coalesce(p_importo, 0), 2)::numeric(10,2);
  v_dal date;
  v_residuo numeric(10,2);
  v_m1 uuid;
  v_m2 uuid;
  v_debitore uuid;
  v_debitore_nome text;
  v_da_nome text;
begin
  if not public.is_member(p_fondo_id) then
    raise exception 'Accesso negato: non risulti membro di questo fondo.'
      using errcode = '42501';
  end if;

  if p_data is null then
    raise exception 'Indica la data del versamento.'
      using errcode = 'P0001';
  end if;

  if v_importo <= 0 then
    raise exception 'L''importo del versamento deve essere maggiore di zero.'
      using errcode = 'P0001';
  end if;

  if p_da is null or p_a is null or p_da = p_a then
    raise exception 'Chi versa e chi riceve devono essere due persone diverse del fondo.'
      using errcode = 'P0001';
  end if;

  if not exists (
    select 1 from public.membri m
    where m.fondo_id = p_fondo_id and m.user_id = p_da
  ) or not exists (
    select 1 from public.membri m
    where m.fondo_id = p_fondo_id and m.user_id = p_a
  ) then
    raise exception 'Chi versa e chi riceve devono essere membri di questo fondo.'
      using errcode = 'P0001';
  end if;

  select f.conguaglio_dal into v_dal
  from public.fondi f
  where f.id = p_fondo_id;

  if v_dal is null or v_mese < v_dal then
    raise exception 'Questo mese è precedente all''avvio del conguaglio: non si registrano versamenti.'
      using errcode = 'P0001';
  end if;

  select m.user_id into v_m1
  from public.membri m
  where m.fondo_id = p_fondo_id
  order by lower(m.nome) collate "it-IT-x-icu", m.user_id
  limit 1;

  select m.user_id into v_m2
  from public.membri m
  where m.fondo_id = p_fondo_id
  order by lower(m.nome) collate "it-IT-x-icu", m.user_id
  offset 1 limit 1;

  if not ((p_da = v_m1 and p_a = v_m2) or (p_da = v_m2 and p_a = v_m1)) then
    raise exception 'Il versamento deve andare da una persona del fondo all''altra.'
      using errcode = 'P0001';
  end if;

  v_residuo := public.residuo_oggi(p_fondo_id, v_mese);

  if v_residuo = 0 then
    raise exception 'Il mese di imputazione non ha un residuo da versare.'
      using errcode = 'P0001';
  end if;

  if v_residuo > 0 then
    v_debitore := v_m2;
  else
    v_debitore := v_m1;
  end if;

  select m.nome into v_debitore_nome
  from public.membri m
  where m.fondo_id = p_fondo_id and m.user_id = v_debitore;

  select m.nome into v_da_nome
  from public.membri m
  where m.fondo_id = p_fondo_id and m.user_id = p_da;

  if p_da <> v_debitore then
    raise exception 'Versamento rifiutato: % non è il debitore del residuo di questo mese. Deve versare %.',
      coalesce(v_da_nome, 'questa persona'),
      coalesce(v_debitore_nome, 'l''altra persona')
      using errcode = 'P0001';
  end if;

  if p_a = p_da or (v_residuo > 0 and p_a <> v_m1) or (v_residuo < 0 and p_a <> v_m2) then
    raise exception 'Chi riceve deve essere la persona creditrice del residuo di questo mese.'
      using errcode = 'P0001';
  end if;

  if v_importo > abs(v_residuo) then
    raise exception 'L''importo supera il residuo del mese di imputazione. Restano da versare % €.',
      replace(to_char(abs(v_residuo), 'FM999999990.00'), '.', ',')
      using errcode = 'P0001';
  end if;

  insert into public.versamenti (fondo_id, data, mese, importo, da, a)
  values (p_fondo_id, p_data, v_mese, v_importo, p_da, p_a);

  return public.get_situazione_mese(p_fondo_id, v_mese);
end;
$$;

create or replace function public.elimina_versamento(
  p_versamento_id uuid
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_fondo uuid;
  v_mese date;
begin
  select v.fondo_id, v.mese into v_fondo, v_mese
  from public.versamenti v
  where v.id = p_versamento_id;

  if v_fondo is null then
    raise exception 'Versamento non trovato.'
      using errcode = 'P0001';
  end if;

  if not public.is_member(v_fondo) then
    raise exception 'Accesso negato: non risulti membro di questo fondo.'
      using errcode = '42501';
  end if;

  delete from public.versamenti
  where id = p_versamento_id;

  return public.get_situazione_mese(v_fondo, v_mese);
end;
$$;

-- La chiusura non scrive più versato_il.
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

  insert into public.chiusure (fondo_id, mese, riserva_iniziale)
  values (p_fondo_id, v_mese, v_riserva)
  on conflict (fondo_id, mese) do nothing;
end;
$$;

create or replace function public.apri_mese(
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
  v_mese_prec date := (date_trunc('month', p_mese) - interval '1 month')::date;
  v_esiste boolean := false;
  v_prev jsonb;
  v_riserva numeric(10,2) := 0.00;
  v_ha_precedente boolean := false;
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
    return public.get_situazione_mese(p_fondo_id, v_mese);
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

  insert into public.chiusure (fondo_id, mese, riserva_iniziale)
  values (p_fondo_id, v_mese, v_riserva)
  on conflict (fondo_id, mese) do nothing;

  return public.get_situazione_mese(p_fondo_id, v_mese);
end;
$$;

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

  insert into public.chiusure (fondo_id, mese, riserva_iniziale)
  values (p_fondo_id, v_mese, round(coalesce(p_riserva, 0), 2)::numeric(10,2))
  on conflict (fondo_id, mese)
  do update set
    riserva_iniziale = excluded.riserva_iniziale;

  return public.get_situazione_mese(p_fondo_id, v_mese);
end;
$$;

-- Le vecchie funzioni non scrivono più versato_il.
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
begin
  raise exception 'Il conguaglio si registra con i versamenti parziali, non con una data di chiusura.'
    using errcode = 'P0001';
end;
$$;

create or replace function public.annulla_conguaglio_versato(
  p_fondo_id uuid,
  p_mese date
)
returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
begin
  raise exception 'Per correggere un versamento eliminalo e inseriscilo di nuovo.'
    using errcode = 'P0001';
end;
$$;

revoke all on function public.saldo_mese(uuid, date) from anon, public;
revoke all on function public.versamenti_firmati(uuid, date, date, date) from anon, public;
revoke all on function public.residuo_oggi(uuid, date) from anon, public;
revoke all on function public.residuo_fine_mese(uuid, date) from anon, public;
revoke all on function public.riporto_residuo_mese(uuid, date) from anon, public;
revoke all on function public.mese_imputazione_default(uuid, uuid, date) from anon, public;
revoke all on function public.proposta_versamento(uuid, date) from anon, public;
revoke all on function public.get_situazione_mese(uuid, date) from anon, public;
revoke all on function public.registra_versamento(uuid, date, date, numeric, uuid, uuid) from anon, public;
revoke all on function public.elimina_versamento(uuid) from anon, public;
revoke all on function public.assicura_chiusura_mese(uuid, date) from anon, public;
revoke all on function public.apri_mese(uuid, date) from anon, public;
revoke all on function public.imposta_riserva_iniziale(uuid, date, numeric) from anon, public;
revoke all on function public.segna_conguaglio_versato(uuid, date, date) from anon, public;
revoke all on function public.annulla_conguaglio_versato(uuid, date) from anon, public;

grant execute on function public.saldo_mese(uuid, date) to authenticated;
grant execute on function public.versamenti_firmati(uuid, date, date, date) to authenticated;
grant execute on function public.residuo_oggi(uuid, date) to authenticated;
grant execute on function public.residuo_fine_mese(uuid, date) to authenticated;
grant execute on function public.riporto_residuo_mese(uuid, date) to authenticated;
grant execute on function public.mese_imputazione_default(uuid, uuid, date) to authenticated;
grant execute on function public.proposta_versamento(uuid, date) to authenticated;
grant execute on function public.get_situazione_mese(uuid, date) to authenticated;
grant execute on function public.registra_versamento(uuid, date, date, numeric, uuid, uuid) to authenticated;
grant execute on function public.elimina_versamento(uuid) to authenticated;
grant execute on function public.assicura_chiusura_mese(uuid, date) to authenticated;
grant execute on function public.apri_mese(uuid, date) to authenticated;
grant execute on function public.imposta_riserva_iniziale(uuid, date, numeric) to authenticated;
grant execute on function public.segna_conguaglio_versato(uuid, date, date) to authenticated;
grant execute on function public.annulla_conguaglio_versato(uuid, date) to authenticated;
