-- Migrazione 005: tracciamento dei versamenti e ripristino della riserva del mese successivo.
-- Eseguire dopo 000, 001, 002, 003 e 004.
-- Non ricalcola le chiusure già salvate.

create table if not exists public.eventi_versamento (
  id uuid primary key default gen_random_uuid(),
  fondo_id uuid not null,
  mese date not null,
  mese_successivo date not null,
  azione text not null,
  riserva_successiva_precedente numeric(10,2),
  chiusura_successiva_esisteva boolean not null default false,
  versato_il date,
  user_id uuid not null references auth.users (id),
  creato_il timestamptz not null default now(),
  constraint eventi_versamento_azione_check
    check (azione in ('segna', 'annulla')),
  constraint eventi_versamento_mese_primo_del_mese
    check (mese = date_trunc('month', mese)::date),
  constraint eventi_versamento_mese_successivo_primo_del_mese
    check (mese_successivo = date_trunc('month', mese_successivo)::date),
  constraint eventi_versamento_chiusura_fk
    foreign key (fondo_id, mese) references public.chiusure (fondo_id, mese)
);

create index if not exists idx_eventi_versamento_fondo_mese_creato
  on public.eventi_versamento (fondo_id, mese, creato_il desc);

alter table public.eventi_versamento enable row level security;

drop policy if exists pari_eventi_versamento_select on public.eventi_versamento;
create policy pari_eventi_versamento_select
on public.eventi_versamento
for select
to authenticated
using (public.is_member(fondo_id));

drop policy if exists pari_eventi_versamento_insert on public.eventi_versamento;
create policy pari_eventi_versamento_insert
on public.eventi_versamento
for insert
to authenticated
with check (
  public.is_member(fondo_id)
  and user_id = auth.uid()
);

revoke all on public.eventi_versamento from anon, public;
grant select, insert on public.eventi_versamento to authenticated;

-- Serve per ripristinare il mese successivo quando, prima del versamento, la riga non esisteva.
drop policy if exists pari_chiusure_delete on public.chiusure;
create policy pari_chiusure_delete
on public.chiusure
for delete
to authenticated
using (public.is_member(fondo_id));

grant delete on public.chiusure to authenticated;

-- Segna il conguaglio come versato.
-- Prima di sovrascrivere la riserva del mese successivo, salva il valore precedente in eventi_versamento.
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
  v_riserva_succ_prec numeric(10,2);
  v_chiusura_succ_esiste boolean := false;
  v_data date := coalesce(p_data_versamento, current_date);
begin
  if not public.is_member(p_fondo_id) then
    raise exception 'Accesso negato: non risulti membro di questo fondo.'
      using errcode = '42501';
  end if;

  if auth.uid() is null then
    raise exception 'Accesso negato: sessione non valida.'
      using errcode = '42501';
  end if;

  v_stato := public.get_situazione_mese(p_fondo_id, v_mese);
  v_riserva_iniziale := coalesce((v_stato->>'riserva_iniziale')::numeric(10,2), 0.00);
  v_fondo_cassa := coalesce((v_stato->>'fondo_cassa')::numeric(10,2), 0.00);

  insert into public.chiusure (fondo_id, mese, riserva_iniziale, versato_il)
  values (p_fondo_id, v_mese, v_riserva_iniziale, v_data)
  on conflict (fondo_id, mese)
  do update set
    versato_il = excluded.versato_il;

  v_stato := public.get_situazione_mese(p_fondo_id, v_mese);
  v_fondo_cassa := coalesce((v_stato->>'fondo_cassa')::numeric(10,2), 0.00);

  select c.riserva_iniziale
    into v_riserva_succ_prec
  from public.chiusure c
  where c.fondo_id = p_fondo_id
    and date_trunc('month', c.mese)::date = v_mese_succ;

  v_chiusura_succ_esiste := found;

  insert into public.eventi_versamento (
    fondo_id,
    mese,
    mese_successivo,
    azione,
    riserva_successiva_precedente,
    chiusura_successiva_esisteva,
    versato_il,
    user_id
  ) values (
    p_fondo_id,
    v_mese,
    v_mese_succ,
    'segna',
    v_riserva_succ_prec,
    v_chiusura_succ_esiste,
    v_data,
    auth.uid()
  );

  insert into public.chiusure (fondo_id, mese, riserva_iniziale, versato_il)
  values (p_fondo_id, v_mese_succ, v_fondo_cassa, null)
  on conflict (fondo_id, mese)
  do update set
    riserva_iniziale = excluded.riserva_iniziale;

  return public.get_situazione_mese(p_fondo_id, v_mese);
end;
$$;

-- Annulla il versamento: ripristina la riserva del mese successivo dal log.
-- Blocca l'operazione se il mese successivo risulta già versato.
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
  v_mese_succ date := (date_trunc('month', p_mese) + interval '1 month')::date;
  v_versato_succ date;
  v_evento public.eventi_versamento%rowtype;
  v_ha_evento boolean := false;
begin
  if not public.is_member(p_fondo_id) then
    raise exception 'Accesso negato: non risulti membro di questo fondo.'
      using errcode = '42501';
  end if;

  if auth.uid() is null then
    raise exception 'Accesso negato: sessione non valida.'
      using errcode = '42501';
  end if;

  select c.versato_il
    into v_versato_succ
  from public.chiusure c
  where c.fondo_id = p_fondo_id
    and date_trunc('month', c.mese)::date = v_mese_succ;

  if v_versato_succ is not null then
    raise exception 'Non puoi annullare il versamento: il mese successivo risulta già versato. Annulla prima il versamento del mese successivo.'
      using errcode = 'P0001';
  end if;

  select *
    into v_evento
  from public.eventi_versamento e
  where e.fondo_id = p_fondo_id
    and e.mese = v_mese
    and e.azione = 'segna'
  order by e.creato_il desc
  limit 1;

  v_ha_evento := found;

  update public.chiusure
  set versato_il = null
  where fondo_id = p_fondo_id
    and date_trunc('month', mese)::date = v_mese;

  if v_ha_evento then
    if v_evento.chiusura_successiva_esisteva then
      update public.chiusure
      set riserva_iniziale = v_evento.riserva_successiva_precedente
      where fondo_id = p_fondo_id
        and date_trunc('month', mese)::date = v_mese_succ
        and versato_il is null;
    else
      delete from public.chiusure
      where fondo_id = p_fondo_id
        and date_trunc('month', mese)::date = v_mese_succ
        and versato_il is null;
    end if;
  end if;

  insert into public.eventi_versamento (
    fondo_id,
    mese,
    mese_successivo,
    azione,
    riserva_successiva_precedente,
    chiusura_successiva_esisteva,
    versato_il,
    user_id
  ) values (
    p_fondo_id,
    v_mese,
    v_mese_succ,
    'annulla',
    case when v_ha_evento then v_evento.riserva_successiva_precedente else null end,
    case when v_ha_evento then v_evento.chiusura_successiva_esisteva else false end,
    null,
    auth.uid()
  );

  return public.get_situazione_mese(p_fondo_id, v_mese);
end;
$$;

revoke all on function public.segna_conguaglio_versato(uuid, date, date) from anon, public;
revoke all on function public.annulla_conguaglio_versato(uuid, date) from anon, public;
grant execute on function public.segna_conguaglio_versato(uuid, date, date) to authenticated;
grant execute on function public.annulla_conguaglio_versato(uuid, date) to authenticated;
