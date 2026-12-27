-- Migrazione 003: Indici, vincoli sul mese di competenza e permessi minimi

create index if not exists idx_movimenti_fondo_mese_data
  on public.movimenti (fondo_id, mese, data desc, creato_il desc);

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'movimenti_mese_primo_del_mese'
  ) then
    alter table public.movimenti
      add constraint movimenti_mese_primo_del_mese
      check (mese = date_trunc('month', mese)::date);
  end if;

  if not exists (
    select 1 from pg_constraint where conname = 'chiusure_mese_primo_del_mese'
  ) then
    alter table public.chiusure
      add constraint chiusure_mese_primo_del_mese
      check (mese = date_trunc('month', mese)::date);
  end if;
end $$;

-- Permessi minimi: solo utenti autenticati (mai anon)
revoke all on public.v_riepilogo_movimenti_mese from anon, public;
revoke all on public.v_dettaglio_persona_mese from anon, public;
revoke all on public.v_bilancio_mensile from anon, public;

grant select on public.v_riepilogo_movimenti_mese to authenticated;
grant select on public.v_dettaglio_persona_mese to authenticated;
grant select on public.v_bilancio_mensile to authenticated;

revoke all on function public.get_situazione_mese(uuid, date) from anon, public;
revoke all on function public.segna_conguaglio_versato(uuid, date, date) from anon, public;
revoke all on function public.annulla_conguaglio_versato(uuid, date) from anon, public;
revoke all on function public.imposta_riserva_iniziale(uuid, date, numeric) from anon, public;

grant execute on function public.get_situazione_mese(uuid, date) to authenticated;
grant execute on function public.segna_conguaglio_versato(uuid, date, date) to authenticated;
grant execute on function public.annulla_conguaglio_versato(uuid, date) to authenticated;
grant execute on function public.imposta_riserva_iniziale(uuid, date, numeric) to authenticated;
