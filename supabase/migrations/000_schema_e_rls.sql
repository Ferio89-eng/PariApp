-- Migrazione 000: schema base, is_member e Row Level Security.
-- Idempotente: crea solo ciò che manca. Non cancella tabelle né dati esistenti.
-- Eseguire per primo nell'SQL Editor di Supabase.

create extension if not exists pgcrypto;

create table if not exists public.fondi (
  id uuid primary key default gen_random_uuid(),
  nome text not null
);

create table if not exists public.membri (
  fondo_id uuid not null references public.fondi (id),
  user_id uuid not null references auth.users (id),
  nome text not null,
  primary key (fondo_id, user_id)
);

create table if not exists public.movimenti (
  id uuid primary key default gen_random_uuid(),
  fondo_id uuid not null references public.fondi (id),
  data date not null,
  mese date not null,
  descrizione text not null,
  causale text,
  tipo text not null,
  importo numeric(10,2) not null,
  persona uuid not null,
  creato_il timestamptz default now()
);

create table if not exists public.chiusure (
  fondo_id uuid not null references public.fondi (id),
  mese date not null,
  riserva_iniziale numeric(10,2) not null,
  versato_il date,
  primary key (fondo_id, mese)
);

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'movimenti_tipo_check'
  ) then
    alter table public.movimenti
      add constraint movimenti_tipo_check
      check (tipo in ('spesa', 'entrata', 'contributo'));
  end if;

  if not exists (
    select 1 from pg_constraint where conname = 'movimenti_importo_positivo'
  ) then
    alter table public.movimenti
      add constraint movimenti_importo_positivo
      check (importo > 0);
  end if;

  if not exists (
    select 1 from pg_constraint where conname = 'movimenti_persona_membro'
  ) then
    alter table public.movimenti
      add constraint movimenti_persona_membro
      foreign key (fondo_id, persona) references public.membri (fondo_id, user_id);
  end if;
end $$;

-- Crea is_member solo se manca, per non sovrascrivere la funzione già presente.
do $$
begin
  if not exists (
    select 1
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname = 'is_member'
  ) then
    create function public.is_member(p_fondo_id uuid)
    returns boolean
    language sql
    stable
    security definer
    set search_path = public
    as $fn$
      select exists (
        select 1
        from public.membri m
        where m.fondo_id = p_fondo_id
          and m.user_id = auth.uid()
      );
    $fn$;
  end if;
end $$;

revoke all on function public.is_member(uuid) from public, anon;
grant execute on function public.is_member(uuid) to authenticated;

alter table public.fondi enable row level security;
alter table public.membri enable row level security;
alter table public.movimenti enable row level security;
alter table public.chiusure enable row level security;

-- Policy additive: se esistono già policy equivalenti restano attive.
drop policy if exists pari_fondi_select on public.fondi;
create policy pari_fondi_select
on public.fondi
for select
to authenticated
using (public.is_member(id));

drop policy if exists pari_membri_select on public.membri;
create policy pari_membri_select
on public.membri
for select
to authenticated
using (public.is_member(fondo_id));

drop policy if exists pari_movimenti_select on public.movimenti;
create policy pari_movimenti_select
on public.movimenti
for select
to authenticated
using (public.is_member(fondo_id));

drop policy if exists pari_movimenti_insert on public.movimenti;
create policy pari_movimenti_insert
on public.movimenti
for insert
to authenticated
with check (public.is_member(fondo_id));

drop policy if exists pari_movimenti_update on public.movimenti;
create policy pari_movimenti_update
on public.movimenti
for update
to authenticated
using (public.is_member(fondo_id))
with check (public.is_member(fondo_id));

drop policy if exists pari_movimenti_delete on public.movimenti;
create policy pari_movimenti_delete
on public.movimenti
for delete
to authenticated
using (public.is_member(fondo_id));

drop policy if exists pari_chiusure_select on public.chiusure;
create policy pari_chiusure_select
on public.chiusure
for select
to authenticated
using (public.is_member(fondo_id));

drop policy if exists pari_chiusure_insert on public.chiusure;
create policy pari_chiusure_insert
on public.chiusure
for insert
to authenticated
with check (public.is_member(fondo_id));

drop policy if exists pari_chiusure_update on public.chiusure;
create policy pari_chiusure_update
on public.chiusure
for update
to authenticated
using (public.is_member(fondo_id))
with check (public.is_member(fondo_id));

revoke all on public.fondi from anon, public;
revoke all on public.membri from anon, public;
revoke all on public.movimenti from anon, public;
revoke all on public.chiusure from anon, public;

grant select on public.fondi to authenticated;
grant select on public.membri to authenticated;
grant select, insert, update, delete on public.movimenti to authenticated;
grant select, insert, update on public.chiusure to authenticated;
