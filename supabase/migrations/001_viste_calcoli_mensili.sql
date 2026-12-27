-- Migrazione 001: Viste di calcolo mensile, conguaglio esatto e bilancio
-- Presuppone le tabelle già esistenti: fondi, membri, movimenti, chiusure
-- e la funzione is_member(uuid) con RLS attiva.
-- Tutte le viste usano security_invoker = true per rispettare rigorosamente la RLS.

-- 1. Riepilogo movimenti aggregati per fondo e mese
create or replace view public.v_riepilogo_movimenti_mese
with (security_invoker = true) as
with mesi_con_dati as (
  select fondo_id, date_trunc('month', mese)::date as mese from public.movimenti
  union
  select fondo_id, date_trunc('month', mese)::date as mese from public.chiusure
),
limiti_mesi as (
  select
    fondo_id,
    min(mese) as primo_mese,
    max(mese) as ultimo_mese
  from mesi_con_dati
  group by fondo_id
),
serie_mesi as (
  select
    l.fondo_id,
    generate_series(l.primo_mese, l.ultimo_mese, interval '1 month')::date as mese
  from limiti_mesi l
),
aggregati as (
  select
    fondo_id,
    date_trunc('month', mese)::date as mese,
    coalesce(sum(importo) filter (where tipo = 'spesa'), 0)::numeric(10,2) as totale_spese,
    coalesce(sum(importo) filter (where tipo = 'entrata'), 0)::numeric(10,2) as totale_entrate,
    coalesce(sum(importo) filter (where tipo = 'contributo'), 0)::numeric(10,2) as totale_contributi,
    count(*)::integer as numero_movimenti
  from public.movimenti
  group by fondo_id, date_trunc('month', mese)::date
)
select
  s.fondo_id,
  s.mese,
  coalesce(a.totale_spese, 0)::numeric(10,2) as totale_spese,
  coalesce(a.totale_entrate, 0)::numeric(10,2) as totale_entrate,
  coalesce(a.totale_contributi, 0)::numeric(10,2) as totale_contributi,
  (coalesce(a.totale_spese, 0) - coalesce(a.totale_entrate, 0))::numeric(10,2) as spesa_netta_da_dividere,
  coalesce(a.numero_movimenti, 0)::integer as numero_movimenti
from serie_mesi s
left join aggregati a
  on a.fondo_id = s.fondo_id and a.mese = s.mese;

-- 2. Dettaglio per persona e mese con arrotondamento senza scarto di 0,01 €
-- Con 2 membri:
--   - la quota e il delta del primo membro sono arrotondati a 2 decimali;
--   - la quota e il delta del secondo membro sono calcolati per differenza,
--     così quota_1 + quota_2 = (spese - entrate) e delta_1 + delta_2 = 0,00 €.
-- I contributi sono mostrati a parte e NON rientrano mai nel calcolo della quota.
create or replace view public.v_dettaglio_persona_mese
with (security_invoker = true) as
with membri_ordinati as (
  select
    fondo_id,
    user_id,
    nome,
    row_number() over (partition by fondo_id order by user_id)::integer as rn,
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

-- 3. Bilancio mensile ricorsivo: riporto con segno, fondo cassa,
--    conto economico e stato patrimoniale che quadra sempre.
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
      row_number() over (partition by fondo_id order by user_id)::integer as rn,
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
  -- Primo mese del fondo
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

  -- Mesi successivi: eredita fondo cassa come riserva (se non già salvata)
  -- e riporta con segno il conguaglio totale precedente se non ancora versato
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
  -- Conto economico mensile
  round(r.totale_entrate + r.totale_contributi, 2)::numeric(10,2) as ricavi,
  r.totale_spese as costi,
  round((r.totale_entrate + r.totale_contributi) - r.totale_spese, 2)::numeric(10,2) as utile_netto,
  -- Stato patrimoniale mensile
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
