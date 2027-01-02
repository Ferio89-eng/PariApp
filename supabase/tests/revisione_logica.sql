-- Test della revisione logica. Usa un fondo fittizio e lo cancella alla fine.
-- Non modifica il fondo reale né le riserve già salvate.
-- Prima persona del fondo di prova: Gabriele. Seconda: Marina.

do $$
declare
  v_fondo uuid := 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeee0001';
  v_gabriele uuid := '8fdc9991-82a9-4b75-88b8-f698bd34dfe5';
  v_marina uuid := '80dc3ecf-20b3-41ae-b469-14653c7ab350';
  v_stato jsonb;
  v_confronto jsonb;
  v_gabriele_riga jsonb;
  v_marina_riga jsonb;
  v_riserva_nov numeric(10,2);
  v_riserva_ott numeric(10,2);
  v_riserva_dic numeric(10,2);
begin
  delete from public.movimenti where fondo_id = v_fondo;
  delete from public.chiusure where fondo_id = v_fondo;
  delete from public.membri where fondo_id = v_fondo;
  delete from public.fondi where id = v_fondo;

  insert into public.fondi (id, nome) values (v_fondo, 'Fondo test revisione');
  insert into public.membri (fondo_id, user_id, nome) values
    (v_fondo, v_marina, 'Marina'),
    (v_fondo, v_gabriele, 'Gabriele');

  perform set_config(
    'request.jwt.claims',
    json_build_object('sub', v_gabriele, 'role', 'authenticated')::text,
    true
  );
  perform set_config('request.jwt.claim.sub', v_gabriele::text, true);

  -- e) arrotondamento half-up
  if round(90.01::numeric / 2, 2) <> 45.01 or round(90.01::numeric - 45.01, 2) <> 45.00 then
    raise exception 'Test e fallito: 90,01 non produce 45,01 e 45,00';
  end if;
  if round(62.43::numeric / 2, 2) <> 31.22 or round(62.43::numeric - 31.22, 2) <> 31.21 then
    raise exception 'Test e fallito: 62,43 non produce 31,22 e 31,21';
  end if;

  -- a) Ottobre
  insert into public.chiusure (fondo_id, mese, riserva_iniziale, versato_il)
  values (v_fondo, '2026-10-01', 100.00, null);

  insert into public.movimenti (fondo_id, data, mese, descrizione, tipo, importo, persona) values
    (v_fondo, '2026-10-03', '2026-10-01', 'Spesa Gabriele', 'spesa', 115.58, v_gabriele),
    (v_fondo, '2026-10-04', '2026-10-01', 'Spesa Marina', 'spesa', 34.30, v_marina),
    (v_fondo, '2026-10-05', '2026-10-01', 'Entrata Gabriele', 'entrata', 87.45, v_gabriele);

  v_stato := public.get_situazione_mese(v_fondo, '2026-10-01');

  if (v_stato->>'spesa_netta_da_dividere')::numeric <> 62.43 then
    raise exception 'Test a fallito: spesa netta %', v_stato->>'spesa_netta_da_dividere';
  end if;
  if v_stato->'dettaglio_persone'->0->>'nome' <> 'Gabriele' then
    raise exception 'Test a fallito: la prima persona non è Gabriele';
  end if;

  select value into v_gabriele_riga
  from jsonb_array_elements(v_stato->'dettaglio_persone')
  where value->>'nome' = 'Gabriele';
  select value into v_marina_riga
  from jsonb_array_elements(v_stato->'dettaglio_persone')
  where value->>'nome' = 'Marina';

  if (v_gabriele_riga->>'quota')::numeric <> 31.22
     or (v_marina_riga->>'quota')::numeric <> 31.21
     or (v_gabriele_riga->>'delta')::numeric <> -3.09
     or (v_marina_riga->>'delta')::numeric <> 3.09 then
    raise exception 'Test a fallito: quote o saldi % %', v_gabriele_riga, v_marina_riga;
  end if;
  if (v_stato->>'conguaglio_totale_importo')::numeric <> 3.09
     or v_stato->>'debitore_nome' <> 'Gabriele'
     or v_stato->>'creditore_nome' <> 'Marina' then
    raise exception 'Test a fallito: conguaglio % da % a %',
      v_stato->>'conguaglio_totale_importo', v_stato->>'debitore_nome', v_stato->>'creditore_nome';
  end if;

  -- b) Novembre con ottobre non versato.
  -- Per ottenere i saldi indicati, Gabriele paga 334,84 € e Marina 9,99 €.
  insert into public.chiusure (fondo_id, mese, riserva_iniziale, versato_il)
  values (v_fondo, '2026-11-01', 37.57, null);

  insert into public.movimenti (fondo_id, data, mese, descrizione, tipo, importo, persona) values
    (v_fondo, '2026-11-03', '2026-11-01', 'Spesa Gabriele', 'spesa', 334.84, v_gabriele),
    (v_fondo, '2026-11-04', '2026-11-01', 'Spesa Marina', 'spesa', 9.99, v_marina),
    (v_fondo, '2026-11-05', '2026-11-01', 'Entrata Gabriele', 'entrata', 87.45, v_gabriele),
    (v_fondo, '2026-11-06', '2026-11-01', 'Entrata Marina', 'entrata', 50.00, v_marina);

  v_stato := public.get_situazione_mese(v_fondo, '2026-11-01');
  select value into v_gabriele_riga
  from jsonb_array_elements(v_stato->'dettaglio_persone')
  where value->>'nome' = 'Gabriele';
  select value into v_marina_riga
  from jsonb_array_elements(v_stato->'dettaglio_persone')
  where value->>'nome' = 'Marina';

  if (v_gabriele_riga->>'quota')::numeric <> 103.69
     or (v_marina_riga->>'quota')::numeric <> 103.69
     or (v_gabriele_riga->>'delta')::numeric <> 143.70
     or (v_marina_riga->>'delta')::numeric <> -143.70 then
    raise exception 'Test b fallito: quote o saldi % %', v_gabriele_riga, v_marina_riga;
  end if;
  if (v_stato->>'riporto_m1')::numeric <> -3.09 then
    raise exception 'Test b fallito: riporto %', v_stato->>'riporto_m1';
  end if;
  if (v_stato->>'conguaglio_totale_importo')::numeric <> 140.61
     or v_stato->>'debitore_nome' <> 'Marina'
     or v_stato->>'creditore_nome' <> 'Gabriele' then
    raise exception 'Test b fallito: conguaglio % da % a %',
      v_stato->>'conguaglio_totale_importo', v_stato->>'debitore_nome', v_stato->>'creditore_nome';
  end if;

  -- c) Ottobre versato: riporto zero, conguaglio di novembre 143,70
  update public.chiusure
  set versato_il = '2026-11-02'
  where fondo_id = v_fondo and mese = '2026-10-01';

  v_stato := public.get_situazione_mese(v_fondo, '2026-11-01');
  if (v_stato->>'riporto_m1')::numeric <> 0
     or (v_stato->>'conguaglio_totale_importo')::numeric <> 143.70
     or v_stato->>'debitore_nome' <> 'Marina'
     or v_stato->>'creditore_nome' <> 'Gabriele' then
    raise exception 'Test c fallito: riporto % conguaglio %',
      v_stato->>'riporto_m1', v_stato->>'conguaglio_totale_importo';
  end if;

  -- d) Segna novembre con ottobre di nuovo aperto: entrambi versati, riserve invariate
  update public.chiusure
  set versato_il = null
  where fondo_id = v_fondo and mese = '2026-10-01';

  insert into public.chiusure (fondo_id, mese, riserva_iniziale, versato_il)
  values (v_fondo, '2026-12-01', 12.34, null);

  select riserva_iniziale into v_riserva_ott from public.chiusure where fondo_id = v_fondo and mese = '2026-10-01';
  select riserva_iniziale into v_riserva_nov from public.chiusure where fondo_id = v_fondo and mese = '2026-11-01';
  select riserva_iniziale into v_riserva_dic from public.chiusure where fondo_id = v_fondo and mese = '2026-12-01';

  perform public.segna_conguaglio_versato(v_fondo, '2026-11-01', '2026-12-05');

  if (select versato_il from public.chiusure where fondo_id = v_fondo and mese = '2026-10-01') <> '2026-12-05'
     or (select versato_il from public.chiusure where fondo_id = v_fondo and mese = '2026-11-01') <> '2026-12-05' then
    raise exception 'Test d fallito: versato_il non impostato su ottobre e novembre';
  end if;
  if (select versato_il from public.chiusure where fondo_id = v_fondo and mese = '2026-12-01') is not null then
    raise exception 'Test d fallito: dicembre non doveva essere segnato';
  end if;
  if (select riserva_iniziale from public.chiusure where fondo_id = v_fondo and mese = '2026-10-01') <> v_riserva_ott
     or (select riserva_iniziale from public.chiusure where fondo_id = v_fondo and mese = '2026-11-01') <> v_riserva_nov
     or (select riserva_iniziale from public.chiusure where fondo_id = v_fondo and mese = '2026-12-01') <> v_riserva_dic then
    raise exception 'Test d fallito: una riserva è cambiata';
  end if;

  -- Riporta ottobre e novembre aperti per il test della riserva
  update public.chiusure
  set versato_il = null
  where fondo_id = v_fondo and mese in ('2026-10-01', '2026-11-01');

  -- f) La riserva salvata non cambia dopo la modifica di un movimento precedente
  update public.movimenti
  set importo = 40.00
  where fondo_id = v_fondo
    and mese = '2026-10-01'
    and descrizione = 'Spesa Marina';

  if (select riserva_iniziale from public.chiusure where fondo_id = v_fondo and mese = '2026-11-01') <> 37.57 then
    raise exception 'Test f fallito: la riserva di novembre è cambiata da sola';
  end if;

  v_confronto := public.confronta_riserva_mese(v_fondo, '2026-11-01');
  if coalesce((v_confronto->>'riserva_divergente')::boolean, false) is not true then
    raise exception 'Test f fallito: manca l''avviso di riserva divergente %', v_confronto;
  end if;

  -- Il ricalcolo avviene solo con una chiamata esplicita, come dopo la conferma
  perform public.imposta_riserva_iniziale(
    v_fondo,
    '2026-11-01',
    (v_confronto->>'riserva_attesa')::numeric
  );
  if (select riserva_iniziale from public.chiusure where fondo_id = v_fondo and mese = '2026-11-01')
     <> (v_confronto->>'riserva_attesa')::numeric then
    raise exception 'Test f fallito: il ricalcolo non ha aggiornato la riserva';
  end if;

  delete from public.movimenti where fondo_id = v_fondo;
  delete from public.chiusure where fondo_id = v_fondo;
  delete from public.membri where fondo_id = v_fondo;
  delete from public.fondi where id = v_fondo;
exception
  when others then
    delete from public.movimenti where fondo_id = v_fondo;
    delete from public.chiusure where fondo_id = v_fondo;
    delete from public.membri where fondo_id = v_fondo;
    delete from public.fondi where id = v_fondo;
    raise;
end $$;
