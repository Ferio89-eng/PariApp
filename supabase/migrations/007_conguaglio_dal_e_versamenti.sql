-- Migrazione 007: data di avvio del conguaglio e tabella dei versamenti parziali.
-- Idempotente. Non modifica movimenti né righe di chiusure.
-- chiusure.versato_il resta in tabella e non viene più letta né scritta dalle funzioni nuove.
-- Eseguire dopo 000, 001, 002, 003, 004, 005 e 006.

alter table public.fondi
  add column if not exists conguaglio_dal date;

update public.fondi
set conguaglio_dal = date '2026-09-01'
where conguaglio_dal is null;

alter table public.fondi
  alter column conguaglio_dal set default date '2026-09-01';

alter table public.fondi
  alter column conguaglio_dal set not null;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'fondi_conguaglio_dal_primo_mese'
  ) then
    alter table public.fondi
      add constraint fondi_conguaglio_dal_primo_mese
      check (conguaglio_dal = date_trunc('month', conguaglio_dal)::date);
  end if;
end $$;

-- Il fondo già presente parte dal 1° settembre 2026.
update public.fondi
set conguaglio_dal = date '2026-09-01'
where id = 'd1772d4f-95af-4534-a26e-c4648f85192a'
  and conguaglio_dal is distinct from date '2026-09-01';

create table if not exists public.versamenti (
  id uuid primary key default gen_random_uuid(),
  fondo_id uuid not null references public.fondi (id),
  data date not null,
  mese date not null,
  importo numeric(10,2) not null,
  da uuid not null,
  a uuid not null,
  creato_il timestamptz not null default now()
);

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'versamenti_importo_positivo'
  ) then
    alter table public.versamenti
      add constraint versamenti_importo_positivo
      check (importo > 0);
  end if;

  if not exists (
    select 1 from pg_constraint where conname = 'versamenti_da_diverso_a'
  ) then
    alter table public.versamenti
      add constraint versamenti_da_diverso_a
      check (da <> a);
  end if;

  if not exists (
    select 1 from pg_constraint where conname = 'versamenti_mese_primo'
  ) then
    alter table public.versamenti
      add constraint versamenti_mese_primo
      check (mese = date_trunc('month', mese)::date);
  end if;

  if not exists (
    select 1 from pg_constraint where conname = 'versamenti_da_membro'
  ) then
    alter table public.versamenti
      add constraint versamenti_da_membro
      foreign key (fondo_id, da) references public.membri (fondo_id, user_id);
  end if;

  if not exists (
    select 1 from pg_constraint where conname = 'versamenti_a_membro'
  ) then
    alter table public.versamenti
      add constraint versamenti_a_membro
      foreign key (fondo_id, a) references public.membri (fondo_id, user_id);
  end if;
end $$;

create index if not exists versamenti_fondo_mese_idx
  on public.versamenti (fondo_id, mese);

create index if not exists versamenti_fondo_data_idx
  on public.versamenti (fondo_id, data);

alter table public.versamenti enable row level security;

drop policy if exists pari_versamenti_select on public.versamenti;
create policy pari_versamenti_select
on public.versamenti
for select
to authenticated
using (public.is_member(fondo_id));

drop policy if exists pari_versamenti_insert on public.versamenti;
create policy pari_versamenti_insert
on public.versamenti
for insert
to authenticated
with check (public.is_member(fondo_id));

drop policy if exists pari_versamenti_delete on public.versamenti;
create policy pari_versamenti_delete
on public.versamenti
for delete
to authenticated
using (public.is_member(fondo_id));

revoke all on public.versamenti from anon, public;
grant select, insert, delete on public.versamenti to authenticated;

-- Ricostruisce il versato di settembre: Marina versa a Gabriele 42,53 €.
-- La data 18/09/2026 è approssimata e si potrà correggere eliminando e reinserendo.
insert into public.versamenti (fondo_id, data, mese, importo, da, a)
select
  'd1772d4f-95af-4534-a26e-c4648f85192a',
  date '2026-09-18',
  date '2026-09-01',
  42.53,
  '80dc3ecf-20b3-41ae-b469-14653c7ab350',
  '8fdc9991-82a9-4b75-88b8-f698bd34dfe5'
where exists (
  select 1
  from public.membri
  where fondo_id = 'd1772d4f-95af-4534-a26e-c4648f85192a'
    and user_id = '80dc3ecf-20b3-41ae-b469-14653c7ab350'
)
and exists (
  select 1
  from public.membri
  where fondo_id = 'd1772d4f-95af-4534-a26e-c4648f85192a'
    and user_id = '8fdc9991-82a9-4b75-88b8-f698bd34dfe5'
)
and not exists (
  select 1
  from public.versamenti v
  where v.fondo_id = 'd1772d4f-95af-4534-a26e-c4648f85192a'
    and v.mese = date '2026-09-01'
    and v.importo = 42.53
    and v.da = '80dc3ecf-20b3-41ae-b469-14653c7ab350'
    and v.a = '8fdc9991-82a9-4b75-88b8-f698bd34dfe5'
);
