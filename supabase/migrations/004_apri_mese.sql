-- Migrazione 004: apertura idempotente del mese e confronto della riserva salvata.
-- Non ricalcola le chiusure già esistenti. Eseguire dopo 000, 001, 002 e 003.
-- Se in passato è stata eseguita la migrazione di riallineo automatico, questo file
-- rimuove trigger e funzioni che riscrivevano le riserve successive.

drop trigger if exists trg_blocca_movimenti_mese_versato on public.movimenti;
drop trigger if exists trg_riallinea_dopo_movimento on public.movimenti;
drop function if exists public.riallinea_dopo_movimento();
drop function if exists public.blocca_movimenti_mese_versato();
drop function if exists public.riallinea_riserve_successive(uuid, date);
drop function if exists public.mese_e_versato(uuid, date);

-- Ripristina le funzioni di 002, nel caso fossero state sostituite dal riallineo automatico.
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

  insert into public.chiusure (fondo_id, mese, riserva_iniziale, versato_il)
  values (p_fondo_id, v_mese, v_riserva_iniziale, coalesce(p_data_versamento, current_date))
  on conflict (fondo_id, mese)
  do update set
    versato_il = excluded.versato_il;

  v_stato := public.get_situazione_mese(p_fondo_id, v_mese);
  v_fondo_cassa := coalesce((v_stato->>'fondo_cassa')::numeric(10,2), 0.00);

  insert into public.chiusure (fondo_id, mese, riserva_iniziale, versato_il)
  values (p_fondo_id, v_mese_succ, v_fondo_cassa, null)
  on conflict (fondo_id, mese)
  do update set
    riserva_iniziale = excluded.riserva_iniziale;

  return public.get_situazione_mese(p_fondo_id, v_mese);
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

  insert into public.chiusure (fondo_id, mese, riserva_iniziale, versato_il)
  values (p_fondo_id, v_mese, v_riserva, null)
  on conflict (fondo_id, mese) do nothing;

  return public.get_situazione_mese(p_fondo_id, v_mese);
end;
$$;

create or replace function public.confronta_riserva_mese(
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
  v_stato jsonb;
  v_prev jsonb;
  v_salvata numeric(10,2);
  v_attesa numeric(10,2) := 0.00;
  v_primo boolean := true;
  v_ha_precedente boolean := false;
begin
  if not public.is_member(p_fondo_id) then
    raise exception 'Accesso negato: non risulti membro di questo fondo.'
      using errcode = '42501';
  end if;

  v_stato := public.get_situazione_mese(p_fondo_id, v_mese);
  v_salvata := coalesce((v_stato->>'riserva_iniziale')::numeric(10,2), 0.00);
  v_primo := coalesce((v_stato->>'is_primo_mese')::boolean, true);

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
    v_primo := false;
    v_prev := public.get_situazione_mese(p_fondo_id, v_mese_prec);
    v_attesa := coalesce((v_prev->>'fondo_cassa')::numeric(10,2), 0.00);
  else
    v_attesa := v_salvata;
  end if;

  return jsonb_build_object(
    'riserva_salvata', v_salvata,
    'riserva_attesa', v_attesa,
    'riserva_divergente', (not v_primo) and (v_salvata is distinct from v_attesa),
    'is_primo_mese', v_primo
  );
end;
$$;

revoke all on function public.segna_conguaglio_versato(uuid, date, date) from anon, public;
revoke all on function public.annulla_conguaglio_versato(uuid, date) from anon, public;
revoke all on function public.imposta_riserva_iniziale(uuid, date, numeric) from anon, public;
revoke all on function public.apri_mese(uuid, date) from anon, public;
revoke all on function public.confronta_riserva_mese(uuid, date) from anon, public;
grant execute on function public.segna_conguaglio_versato(uuid, date, date) to authenticated;
grant execute on function public.annulla_conguaglio_versato(uuid, date) to authenticated;
grant execute on function public.imposta_riserva_iniziale(uuid, date, numeric) to authenticated;
grant execute on function public.apri_mese(uuid, date) to authenticated;
grant execute on function public.confronta_riserva_mese(uuid, date) to authenticated;
